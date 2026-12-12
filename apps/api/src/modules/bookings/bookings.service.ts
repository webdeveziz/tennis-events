import type { Prisma } from '@prisma/client'
import type {
  BookingDto,
  BookingFilters,
  BookingStatus,
  CancelBookingInput,
  CreateBookingInput,
  EventBookingDto,
  OnsitePaymentInput,
  Paginated,
} from '@tennis/shared'
import {
  EVENT_COMPLETED_REASON,
  PAYMENT_EXPIRED_REASON,
  RELEASED_STATUSES,
  SEAT_HOLDING_STATUSES,
} from '@tennis/shared'
import { EXPIRY_BATCH_SIZE, PAYMENT_REMINDER_MINUTES } from '../../config/booking.js'
import { ConflictError, ForbiddenError, NotFoundError } from '../../errors/AppError.js'
import { env } from '../../config/env.js'
import { logger } from '../../lib/logger.js'
import type { Actor } from '../../types/actor.js'
import { isOwnerOrAdmin } from '../../types/actor.js'
import { aboutBooking, notify } from '../notifications/index.js'
import { refundBooking } from '../payments/index.js'
import { bookingBasePrice } from './bookingPrice.js'
import * as repo from './bookings.repository.js'
import { ONSITE_MARK_MESSAGES, onsiteMarkBlocker } from './onsitePayment.js'
import { graceCutoff, isPaymentOverdue } from './paymentDeadline.js'
import { promoteFromWaitlist, seatFieldsFor } from './waitlist.js'
import type { BookingWithEvent, EventRow } from './dto/booking.dto.js'
import { buildWaitlistPositions, toBookingDto, toEventBookingDto } from './dto/booking.dto.js'

/**
 * Логика домена броней.
 *
 * Жизненный цикл брони:
 *
 *   нет брони ──записаться──▶ pending      (место было)
 *             ├─записаться──▶ paid         (место было, событие бесплатное)
 *             └─записаться──▶ waitlisted   (мест не было)
 *
 *   pending ──оплата──▶ paid ──возврат──▶ refunded
 *   pending | waitlisted | paid ──отмена──▶ cancelled ──возврат──▶ refunded
 *
 *   cancelled | refunded ──записаться снова──▶ pending | paid | waitlisted
 *
 * Стрелки «оплата» и «возврат» проводит не этот модуль, а вебхук
 * платёжного провайдера (модуль payments).
 *
 * Последняя стрелка важна: в базе на пару «событие + игрок» стоит
 * `@@unique`, поэтому повторная запись не создаёт вторую строку, а
 * оживляет старую. Иначе история отмен размножалась бы строками.
 */

/** Статусы, при которых бронь действует и повторно записаться нельзя. */
const isActive = (status: BookingStatus): boolean => !RELEASED_STATUSES.includes(status)

/** Занимает ли бронь место. */
const holdsSeat = (status: BookingStatus): boolean => SEAT_HOLDING_STATUSES.includes(status)

/**
 * Можно ли вообще записываться на это событие.
 *
 * Порядок проверок не случаен: сначала видимость, потом состояние.
 * Черновик и отменённое событие чужому отдаются как «не найдено» — тем
 * же ответом, что и несуществующее. Если отвечать «нельзя», перебором
 * по идентификаторам можно узнать, какие черновики существуют.
 */
const assertBookable = (event: EventRow, actor: Actor): void => {
  const hidden = event.status === 'draft' || event.status === 'cancelled'
  if (hidden && !isOwnerOrAdmin(event.organizerId, actor)) {
    throw new NotFoundError('Событие не найдено')
  }

  if (event.status === 'draft') throw new ConflictError('Событие ещё не опубликовано')
  if (event.status === 'cancelled') throw new ConflictError('Событие отменено')
  if (event.status === 'completed') throw new ConflictError('Событие уже прошло')

  if (event.startsAt.getTime() <= Date.now()) {
    throw new ConflictError('Событие уже началось, записаться нельзя')
  }
}

/**
 * Запись на событие.
 *
 * Вся работа идёт внутри одной транзакции, и первым делом событие берётся
 * на блокировку — см. комментарий к `lockEvent` в репозитории. Коротко:
 * без блокировки два одновременных запроса оба увидят свободное место и
 * оба запишутся на него.
 *
 * Правило «мест нет → отказ» здесь не используется. Если мест нет, игрок
 * встаёт в лист ожидания: как только кто-то отменит бронь, первый в
 * очереди получит место автоматически. Для события на восемь человек, где
 * отмены — обычное дело, это важнее отказа.
 */
export const create = async (input: CreateBookingInput, actor: Actor): Promise<BookingDto> => {
  const bookingId = await repo.transaction(async (tx) => {
    const exists = await repo.lockEvent(tx, input.eventId)
    if (!exists) throw new NotFoundError('Событие не найдено')

    const event = await repo.findEvent(tx, input.eventId)
    if (!event) throw new NotFoundError('Событие не найдено')

    assertBookable(event, actor)

    /**
     * Организатор записаться на своё событие может: в любительском
     * теннисе он обычно играет сам и занимает одно из мест.
     */
    const existing = await repo.findBookingOfUser(tx, event.id, actor.id)
    if (existing && isActive(existing.status)) {
      throw new ConflictError(
        existing.status === 'waitlisted'
          ? 'Вы уже в листе ожидания этого события'
          : 'Вы уже записаны на это событие',
      )
    }

    /**
     * Места пересчитываются ВНУТРИ блокировки. Посчитать их до неё —
     * значит вернуться ровно к той ошибке, от которой блокировка и
     * защищает.
     */
    const taken = await repo.countHeldSeats(tx, event.id)
    const seat =
      taken < event.maxPlayers
        ? seatFieldsFor(event)
        : { status: 'waitlisted' as BookingStatus, paymentDueAt: null }

    if (existing) {
      const revived = await repo.updateBooking(tx, existing.id, {
        ...seat,
        // Новая запись — новые условия: цена фиксируется заново.
        priceKopecks: event.priceKopecks,
        paymentReminderSentAt: null,
        // Отметка об оплате на месте относилась к прошлой записи, не к этой.
        onsitePaidAt: null,
        notes: input.notes ?? null,
        cancelledAt: null,
        cancelledReason: null,
        /**
         * Дата записи сбрасывается намеренно. Очередь ожидания строится
         * по ней, и без сброса человек, отменивший бронь месяц назад и
         * записавшийся снова сегодня, встал бы впереди тех, кто ждёт
         * с прошлой недели.
         */
        createdAt: new Date(),
      })

      return revived.id
    }

    const created = await repo.createBooking(tx, {
      event: { connect: { id: event.id } },
      user: { connect: { id: actor.id } },
      ...seat,
      // Цена на момент записи — подорожание потом игрока не коснётся (bookingPrice.ts).
      priceKopecks: event.priceKopecks,
      notes: input.notes ?? null,
    })

    return created.id
  })

  return getById(bookingId, actor)
}

/**
 * Отмена брони.
 *
 * Отменить может сам игрок, организатор события или администратор.
 *
 * Транзакция с блокировкой нужна и здесь, хотя места тут не занимаются,
 * а освобождаются: освободившееся место сразу передаётся первому в
 * очереди ожидания, и без блокировки его могли бы одновременно получить
 * двое — первый в очереди и кто-то, кто в этот момент записывался.
 */
export const cancel = async (
  id: string,
  input: CancelBookingInput,
  actor: Actor,
): Promise<BookingDto> => {
  const booking = await requireVisibleBooking(id, actor)

  if (!canCancel(booking, actor)) {
    throw new ForbiddenError('Отменить бронь может только её владелец или организатор события')
  }

  /**
   * После начала события бронь уже история: места не вернуть, деньги
   * возвращаются по другим правилам. Администратору оставлена
   * возможность поправить данные вручную — он разбирает спорные случаи.
   */
  if (booking.event.startsAt.getTime() <= Date.now() && actor.role !== 'admin') {
    throw new ConflictError('Событие уже началось, бронь не отменить')
  }

  const wasPaid = await repo.transaction(async (tx) => {
    await repo.lockEvent(tx, booking.eventId)

    /**
     * Бронь перечитывается внутри блокировки. Между проверкой доступа
     * выше и этой строкой её мог отменить кто-то другой — например,
     * организатор в соседней вкладке.
     */
    const fresh = await repo.findBookingOfUser(tx, booking.eventId, booking.userId)
    if (!fresh) throw new NotFoundError('Бронь не найдена')
    if (!isActive(fresh.status)) throw new ConflictError('Бронь уже отменена')

    await repo.updateBooking(tx, fresh.id, {
      status: 'cancelled',
      cancelledAt: new Date(),
      cancelledReason: input.reason ?? null,
    })

    // Отменил не сам игрок, а организатор или администратор — игрок должен узнать.
    if (actor.id !== fresh.userId) {
      await notify(tx, {
        userId: fresh.userId,
        type: 'booking_cancelled',
        data: aboutBooking(fresh, booking.event),
      })
    }

    if (holdsSeat(fresh.status)) {
      await promoteFromWaitlist(tx, booking.event)
    }

    return fresh.status === 'paid'
  })

  /**
   * Деньги возвращаются ПОСЛЕ транзакции: это запрос к внешнему сервису,
   * и держать на время него блокировку события и соединение с базой
   * незачем. Бронь при этом остаётся `cancelled` — в `refunded` её
   * переведёт вебхук провайдера, когда возврат действительно пройдёт.
   *
   * У бесплатного события платежа нет — `refundBooking` это увидит и
   * ничего не сделает. Смотреть на цену события здесь нельзя: её могли
   * поменять уже после оплаты.
   */
  if (wasPaid) {
    await refundBooking(booking.id)
  }

  return getById(id, actor)
}

/**
 * Отменить брони, не оплаченные вовремя, и отдать их места очереди.
 *
 * Вызывается раз в минуту из server.ts (см. lib/scheduler.ts), а не по
 * запросу пользователя: срок истекает сам, и ждать, пока кто-то откроет
 * страницу, нельзя — место нужно следующему в очереди уже сейчас.
 *
 * Каждая бронь обрабатывается в своей транзакции под блокировкой события
 * и перед отменой перепроверяется: между поиском и отменой её могли успеть
 * оплатить. Благодаря этому функцию безопасно запускать параллельно с
 * нескольких экземпляров API — одну бронь дважды не отменят.
 *
 * Бронь, по которой недавно начали оплату, не трогаем: человек может
 * стоять на странице банка. Если оплата всё же придёт после отмены,
 * платёжный модуль вернёт деньги автоматически.
 *
 * Возвращает число отменённых броней.
 */
export const expireOverdueBookings = async (now = new Date()): Promise<number> => {
  const since = graceCutoff(now)
  const candidates = await repo.findOverduePendingBookings(now, since, EXPIRY_BATCH_SIZE)
  let expired = 0

  for (const candidate of candidates) {
    try {
      const done = await repo.transaction(async (tx) => {
        await repo.lockEvent(tx, candidate.eventId)

        const booking = await repo.findBookingWithEventInTx(tx, candidate.id)
        if (!booking || !isPaymentOverdue(booking, now)) return false
        if (await repo.hasFreshInFlightPayment(tx, booking.id, since)) return false

        await repo.updateBooking(tx, booking.id, {
          status: 'cancelled',
          cancelledAt: now,
          cancelledReason: PAYMENT_EXPIRED_REASON,
        })
        await notify(tx, {
          userId: booking.userId,
          type: 'payment_expired',
          data: aboutBooking(booking, booking.event),
        })
        await promoteFromWaitlist(tx, booking.event)
        return true
      })

      if (done) expired += 1
    } catch (error) {
      // Одна сломанная бронь не должна останавливать остальные.
      logger.error(
        { err: error, bookingId: candidate.id },
        'Не удалось отменить просроченную бронь',
      )
    }
  }

  if (expired > 0) logger.info({ expired }, 'Отменены брони с истёкшим сроком оплаты')

  return expired
}

/**
 * Напомнить о скором конце срока оплаты.
 *
 * Вызывается той же фоновой задачей, что и отмена просроченных броней.
 * Напоминание уходит один раз на бронь: отметка ставится атомарно, и в той
 * же транзакции пишется уведомление — либо оба, либо ничего.
 *
 * Возвращает число отправленных напоминаний.
 */
export const remindUpcomingDeadlines = async (now = new Date()): Promise<number> => {
  const until = new Date(now.getTime() + PAYMENT_REMINDER_MINUTES * 60_000)
  const candidates = await repo.findBookingsDueForReminder(now, until, EXPIRY_BATCH_SIZE)
  let reminded = 0

  for (const { id } of candidates) {
    try {
      const done = await repo.transaction(async (tx) => {
        if (!(await repo.claimPaymentReminder(tx, id, now))) return false

        const booking = await repo.findBookingWithEventInTx(tx, id)
        if (!booking?.paymentDueAt) return false

        await notify(tx, {
          userId: booking.userId,
          type: 'payment_reminder',
          data: aboutBooking(booking, booking.event, {
            paymentDueAt: booking.paymentDueAt.toISOString(),
          }),
        })
        return true
      })
      if (done) reminded += 1
    } catch (error) {
      logger.error({ err: error, bookingId: id }, 'Не удалось напомнить о сроке оплаты')
    }
  }

  if (reminded > 0) logger.info({ reminded }, 'Отправлены напоминания о сроке оплаты')
  return reminded
}

/**
 * Закрыть брони прошедшего события, которые так и не стали участием:
 * неоплаченные и лист ожидания. Зовётся доменом событий внутри его
 * транзакции, когда событие переводится в completed, — поэтому принимает tx.
 *
 * Без этого в «Моих бронях» навсегда висели бы «ждёт оплаты» и «вы третий в
 * очереди» на игру, которая уже сыграна. Денег здесь нет: у pending нет
 * успешного платежа (иначе бронь была бы paid), а если оплата всё же придёт
 * позже, платёжный модуль вернёт её автоматически.
 */
export const closeUnconfirmedBookings = (tx: repo.Tx, eventId: string, at: Date): Promise<number> =>
  repo.closeUnconfirmedBookingsOfEvent(tx, eventId, EVENT_COMPLETED_REASON, at)

/**
 * Событие стало бесплатным: брони, ждущие оплаты, сразу получают место.
 * Зовётся доменом событий в его транзакции, когда цена меняется на 0.
 *
 * Если по такой брони уже шла оплата и она всё-таки пройдёт, платёжный
 * модуль вернёт деньги автоматически: бронь к тому времени уже оплачивать
 * не нужно.
 */
/**
 * При оплате на месте ждать онлайн-оплаты нечего: брони, оставшиеся
 * `pending` с тех пор, как платили на сайте, получают «место закреплено».
 * Режим меняется только перезапуском сервера, поэтому достаточно вызвать
 * это один раз при старте. В режиме online ничего не делает.
 */
export const confirmPendingForOnsitePayment = async (): Promise<number> => {
  if (env.PAYMENT_MODE !== 'onsite') return 0
  const count = await repo.confirmAllPendingBookings()
  if (count > 0) logger.info({ count }, 'Оплата на месте: брони, ждавшие оплаты, закреплены')
  return count
}

export const confirmPendingBookingsOfFreeEvent = (tx: repo.Tx, eventId: string): Promise<number> =>
  repo.confirmPendingBookingsOfEvent(tx, eventId)

/**
 * Отмена всех броней события. Зовётся из домена событий, когда организатор
 * отменяет само событие: оставлять людей записанными на то, чего не будет,
 * нельзя.
 *
 * Оплаченным броням деньги возвращаются целиком. Список оплаченных
 * снимается в той же транзакции, что и отмена, под блокировкой события:
 * иначе бронь, оплаченная между «посмотрели» и «отменили», осталась бы
 * отменённой без возврата.
 */
export const cancelAllForEvent = async (eventId: string): Promise<number> => {
  const { count, paidBookingIds } = await repo.transaction(async (tx) => {
    await repo.lockEvent(tx, eventId)
    const event = await repo.findEvent(tx, eventId)
    const result = await repo.cancelActiveBookingsOfEvent(
      tx,
      eventId,
      'Организатор отменил событие',
    )

    // Каждому, кто был записан (включая лист ожидания), — уведомление.
    if (event) {
      await notify(
        tx,
        result.cancelled.map((booking) => ({
          userId: booking.userId,
          type: 'event_cancelled' as const,
          data: aboutBooking(booking, event),
        })),
      )
    }

    return result
  })

  if (count > 0) {
    logger.info(
      { eventId, count, refunds: paidBookingIds.length },
      'Брони отменены вместе с событием',
    )
  }

  /** По одному, а не параллельно: не нужно засыпать провайдера пачкой запросов. */
  for (const bookingId of paidBookingIds) {
    await refundBooking(bookingId)
  }

  return count
}

/** Бронь видит её владелец, организатор события и администратор. */
const canSee = (booking: BookingWithEvent, actor: Actor): boolean =>
  actor.role === 'admin' || booking.userId === actor.id || booking.event.organizerId === actor.id

const canCancel = canSee

const requireVisibleBooking = async (id: string, actor: Actor): Promise<BookingWithEvent> => {
  const booking = await repo.findBookingById(id)
  if (!booking) throw new NotFoundError('Бронь не найдена')

  /** Чужую бронь прячем за «не найдено», а не за «нельзя»: см. события. */
  if (!canSee(booking, actor)) throw new NotFoundError('Бронь не найдена')

  return booking
}

export const getById = async (id: string, actor: Actor): Promise<BookingDto> => {
  const booking = await requireVisibleBooking(id, actor)

  if (booking.status !== 'waitlisted') return toBookingDto(booking, null)

  const positions = buildWaitlistPositions(await repo.findWaitlistOrder([booking.eventId]))

  return toBookingDto(booking, positions.get(booking.id) ?? null)
}

/** Свои брони. Чужие через этот метод не достать: userId берётся из токена. */
export const listMine = async (
  filters: BookingFilters,
  actor: Actor,
): Promise<Paginated<BookingDto>> => {
  const where: Prisma.BookingWhereInput = { userId: actor.id }

  if (filters.status) where.status = filters.status
  if (filters.upcoming) where.event = { startsAt: { gte: new Date() } }

  const { items, total } = await repo.findBookingsOfUser({
    where,
    skip: (filters.page - 1) * filters.perPage,
    take: filters.perPage,
  })

  const positions = await waitlistPositionsFor(items)

  return {
    items: items.map((booking) => toBookingDto(booking, positions.get(booking.id) ?? null)),
    page: filters.page,
    perPage: filters.perPage,
    total,
    totalPages: Math.max(1, Math.ceil(total / filters.perPage)),
  }
}

/**
 * Номера в очереди для целой страницы броней — одним запросом.
 * Если ждущих на странице нет, запроса не будет вовсе.
 */
const waitlistPositionsFor = async (bookings: BookingWithEvent[]): Promise<Map<string, number>> => {
  const eventIds = [
    ...new Set(bookings.filter((b) => b.status === 'waitlisted').map((b) => b.eventId)),
  ]

  if (eventIds.length === 0) return new Map()

  return buildWaitlistPositions(await repo.findWaitlistOrder(eventIds))
}

/**
 * Список записавшихся на событие — для организатора.
 *
 * Здесь, в отличие от карточки события, отдаются телефоны: организатору
 * надо с кем-то связаться, если корт перенесли. Поэтому доступ строгий.
 */
export const listForEvent = async (eventId: string, actor: Actor): Promise<EventBookingDto[]> => {
  const event = await repo.findEventById(eventId)
  if (!event) throw new NotFoundError('Событие не найдено')

  if (!isOwnerOrAdmin(event.organizerId, actor)) {
    throw new ForbiddenError('Список записавшихся виден только организатору события')
  }

  const bookings = await repo.findBookingsOfEvent(eventId)
  const positions = buildWaitlistPositions(
    bookings.filter((booking) => booking.status === 'waitlisted'),
  )

  return bookings.map((booking) =>
    toEventBookingDto(booking, positions.get(booking.id) ?? null, event.priceKopecks),
  )
}

/**
 * Организатор отмечает: игрок отдал деньги администратору на месте (или
 * снимает отметку, если поставил её по ошибке).
 *
 * Сайт эти деньги не видит, поэтому отметка — единственный способ для
 * организатора понять, кто уже заплатил, а с кого ещё взять. На статус
 * брони она не влияет: `paid` при оплате на месте и так значит «место
 * закреплено» (см. docs/03-domain.md, «Оплата на месте»).
 *
 * Доступ — как к списку записавшихся: организатор этого события или
 * администратор. Сам игрок отметить себя оплатившим не может, иначе отметка
 * ничего бы не стоила. Чужой бронь для него выглядит как «не найдено» —
 * так же, как в остальных методах.
 *
 * Отметка идёт под блокировкой события, с перечитыванием брони: её могли
 * отменить в соседней вкладке, и отметка на отменённой брони сбила бы
 * организатора с толку.
 */
export const markOnsitePayment = async (
  id: string,
  input: OnsitePaymentInput,
  actor: Actor,
): Promise<EventBookingDto> => {
  const booking = await requireVisibleBooking(id, actor)

  if (!isOwnerOrAdmin(booking.event.organizerId, actor)) {
    throw new ForbiddenError('Отмечать оплату может только организатор события')
  }

  const updated = await repo.transaction(async (tx) => {
    await repo.lockEvent(tx, booking.eventId)

    // Событие тоже перечитываем: цену могли поменять, пока мы ждали блокировку.
    const event = await repo.findEvent(tx, booking.eventId)
    const fresh = await repo.findBookingWithUser(tx, id)
    if (!event || !fresh) throw new NotFoundError('Бронь не найдена')

    const blocker = onsiteMarkBlocker({
      status: fresh.status,
      priceKopecks: bookingBasePrice(fresh.priceKopecks, event.priceKopecks),
      paidOnline: fresh.payments.length > 0,
    })
    if (blocker) throw new ConflictError(ONSITE_MARK_MESSAGES[blocker])

    /**
     * Повторная отметка не сдвигает время: важен момент, когда деньги
     * получили впервые, а двойной клик не должен его переписать.
     */
    const onsitePaidAt = input.received ? (fresh.onsitePaidAt ?? new Date()) : null
    await repo.updateBooking(tx, fresh.id, { onsitePaidAt })

    return { booking: { ...fresh, onsitePaidAt }, eventPriceKopecks: event.priceKopecks }
  })

  return toEventBookingDto(updated.booking, null, updated.eventPriceKopecks)
}
