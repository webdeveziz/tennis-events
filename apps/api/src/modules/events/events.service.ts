import type { Prisma } from '@prisma/client'
import type {
  CreateEventInput,
  EventDetail,
  EventFilters,
  EventListItem,
  Paginated,
  UpdateEventInput,
} from '@tennis/shared'
import { COMPLETE_BATCH_SIZE } from '../../config/events.js'
import { ConflictError, ForbiddenError, NotFoundError } from '../../errors/AppError.js'
import type { Actor } from '../../types/actor.js'
import { isOwnerOrAdmin } from '../../types/actor.js'
import { logger } from '../../lib/logger.js'
import {
  cancelAllForEvent,
  closeUnconfirmedBookings,
  confirmPendingBookingsOfFreeEvent,
} from '../bookings/index.js'
import * as repo from './events.repository.js'
import { toEventDetail, toEventListItem } from './dto/event.dto.js'
import { isEventFinished } from './eventTiming.js'
import type { TransitionVerdict } from './statusTransition.js'
import { checkStatusTransition } from './statusTransition.js'

/**
 * Логика домена событий.
 *
 * Два правила, которые задают всё остальное:
 *
 *  1. Черновик видит только его автор. Каталог показывает опубликованное.
 *  2. Править событие может автор или администратор. Проверка роли живёт
 *     здесь, а не в интерфейсе: скрытая кнопка защитой не является.
 */

/**
 * Кто совершает действие. Гость — null.
 * Тип общий для всех доменов, поэтому лежит в types/ — иначе домены
 * начали бы импортировать друг друга по кругу.
 */
export type { Actor }

const canManage = (event: { organizerId: string }, actor: Actor): boolean =>
  isOwnerOrAdmin(event.organizerId, actor)

/** Сортировки, разрешённые клиенту. Произвольное поле в orderBy не пускаем. */
const ORDER_BY: Record<EventFilters['sort'], Prisma.EventOrderByWithRelationInput> = {
  startsAt: { startsAt: 'asc' },
  price: { priceKopecks: 'asc' },
  popularity: { bookings: { _count: 'desc' } },
}

const buildWhere = async (
  filters: EventFilters,
  options: { organizerId?: string; publishedOnly: boolean },
): Promise<Prisma.EventWhereInput> => {
  const where: Prisma.EventWhereInput = {}

  if (options.organizerId) where.organizerId = options.organizerId

  /**
   * В каталоге показываем только опубликованные и уже прошедшие события.
   * Черновики и отменённые сюда не попадают независимо от того, что
   * прислал клиент.
   */
  if (options.publishedOnly) {
    where.status = { in: ['published', 'completed'] }
  } else if (filters.status) {
    where.status = filters.status
  }

  if (filters.level) where.level = filters.level
  if (filters.format) where.format = filters.format

  if (filters.priceMin !== undefined || filters.priceMax !== undefined) {
    where.priceKopecks = {
      ...(filters.priceMin !== undefined ? { gte: filters.priceMin } : {}),
      ...(filters.priceMax !== undefined ? { lte: filters.priceMax } : {}),
    }
  }

  if (filters.from || filters.to) {
    where.startsAt = {
      ...(filters.from ? { gte: new Date(filters.from) } : {}),
      ...(filters.to ? { lte: new Date(filters.to) } : {}),
    }
  }

  /**
   * Поиск по названию, описанию и площадке. `mode: 'insensitive'` — без
   * учёта регистра; на больших объёмах это место попросит полнотекстовый
   * индекс, пока хватает обычного LIKE.
   */
  if (filters.search) {
    where.OR = [
      { title: { contains: filters.search, mode: 'insensitive' } },
      { description: { contains: filters.search, mode: 'insensitive' } },
      { venueName: { contains: filters.search, mode: 'insensitive' } },
      { venueAddress: { contains: filters.search, mode: 'insensitive' } },
    ]
  }

  if (filters.onlyAvailable) {
    const fullIds = await repo.findFullFutureEventIds()
    if (fullIds.length > 0) where.id = { notIn: fullIds }
    where.startsAt = { ...(where.startsAt as object), gte: new Date() }
  }

  return where
}

const paginate = async (
  filters: EventFilters,
  options: { organizerId?: string; publishedOnly: boolean },
): Promise<Paginated<EventListItem>> => {
  const where = await buildWhere(filters, options)

  const { items, total } = await repo.findEvents({
    where,
    orderBy: ORDER_BY[filters.sort],
    skip: (filters.page - 1) * filters.perPage,
    take: filters.perPage,
  })

  return {
    items: items.map(toEventListItem),
    page: filters.page,
    perPage: filters.perPage,
    total,
    totalPages: Math.max(1, Math.ceil(total / filters.perPage)),
  }
}

/** Публичный каталог. */
export const list = (filters: EventFilters): Promise<Paginated<EventListItem>> =>
  paginate(filters, { publishedOnly: true })

/** События организатора, включая черновики и отменённые. */
export const listOwn = (
  filters: EventFilters,
  organizerId: string,
): Promise<Paginated<EventListItem>> =>
  paginate(filters, { organizerId, publishedOnly: false })

export const getById = async (id: string, actor: Actor | null): Promise<EventDetail> => {
  const event = await repo.findEventById(id)
  if (!event) throw new NotFoundError('Событие не найдено')

  /**
   * Черновик и отменённое событие видит только автор или администратор.
   * Остальным отвечаем «не найдено», а не «нельзя»: иначе по коду ответа
   * можно перебором узнать, какие черновики вообще существуют.
   */
  const hidden = event.status === 'draft' || event.status === 'cancelled'
  if (hidden && !(actor && canManage(event, actor))) {
    throw new NotFoundError('Событие не найдено')
  }

  return toEventDetail(event, actor?.id ?? null)
}

export const create = async (input: CreateEventInput, actor: Actor): Promise<EventDetail> => {
  const created = await repo.createEvent({
    title: input.title,
    description: input.description,
    startsAt: new Date(input.startsAt),
    durationMinutes: input.durationMinutes,
    priceKopecks: input.priceKopecks,
    maxPlayers: input.maxPlayers,
    level: input.level,
    format: input.format,
    status: input.status,
    venueName: input.venue.name,
    venueAddress: input.venue.address,
    venueLat: input.venue.coordinates.lat,
    venueLng: input.venue.coordinates.lng,
    organizer: { connect: { id: actor.id } },
  })

  return getById(created.id, actor)
}

export const update = async (
  id: string,
  input: UpdateEventInput,
  actor: Actor,
): Promise<EventDetail> => {
  const event = await repo.findEventById(id)
  if (!event) throw new NotFoundError('Событие не найдено')
  if (!canManage(event, actor)) throw new ForbiddenError('Это не ваше событие')

  const data: Prisma.EventUpdateInput = {
    ...(input.title !== undefined ? { title: input.title } : {}),
    ...(input.description !== undefined ? { description: input.description } : {}),
    ...(input.startsAt !== undefined ? { startsAt: new Date(input.startsAt) } : {}),
    ...(input.durationMinutes !== undefined ? { durationMinutes: input.durationMinutes } : {}),
    ...(input.priceKopecks !== undefined ? { priceKopecks: input.priceKopecks } : {}),
    ...(input.maxPlayers !== undefined ? { maxPlayers: input.maxPlayers } : {}),
    ...(input.level !== undefined ? { level: input.level } : {}),
    ...(input.format !== undefined ? { format: input.format } : {}),
    ...(input.status !== undefined ? { status: input.status } : {}),
    ...(input.venue !== undefined
      ? {
          venueName: input.venue.name,
          venueAddress: input.venue.address,
          venueLat: input.venue.coordinates.lat,
          venueLng: input.venue.coordinates.lng,
        }
      : {}),
  }

  /**
   * Проверки, которые зависят от броней, и сама правка — в одной
   * транзакции под блокировкой события, той же, что берёт запись на
   * событие. Иначе игрок мог бы записаться ровно между проверкой «никто не
   * записан» и снятием события с публикации — и остаться с бронью на
   * невидимое событие.
   */
  await repo.transaction(async (tx) => {
    await repo.lockEvent(tx, id)

    const state = await repo.findEventStateInTx(tx, id)
    if (!state) throw new NotFoundError('Событие не найдено')

    if (input.status !== undefined) {
      const verdict = checkStatusTransition(state.status, input.status, state.activeBookings)
      if (!verdict.allowed) {
        throw new ConflictError(TRANSITION_MESSAGES[verdict.reason], {
          status: TRANSITION_MESSAGES[verdict.reason],
        })
      }
    }

    /**
     * Сократить число мест ниже уже занятых нельзя: это оставило бы
     * оплативших людей без места и без объяснения.
     */
    if (input.maxPlayers !== undefined && input.maxPlayers < state.heldSeats) {
      throw new ConflictError(`Мест не может быть меньше, чем уже занято (${state.heldSeats})`, {
        maxPlayers: 'Меньше, чем уже занято',
      })
    }

    await repo.updateEventInTx(tx, id, data)

    /**
     * Событие стало бесплатным — тем, кто ждёт оплаты, платить больше нечего.
     * Остальные изменения цены броней не касаются: каждая бронь помнит цену
     * на момент записи и платит меньшую из двух (bookings/bookingPrice.ts).
     */
    if (input.priceKopecks === 0) {
      await confirmPendingBookingsOfFreeEvent(tx, id)
    }
  })

  return getById(id, actor)
}

/** Объяснения отказа в смене статуса — с подсказкой, что делать вместо. */
const TRANSITION_MESSAGES: Record<
  Extract<TransitionVerdict, { allowed: false }>['reason'],
  string
> = {
  has_bookings:
    'На событие уже записались — снять с публикации нельзя. Отмените событие: брони отменятся, деньги вернутся',
  cancelled: 'Событие отменено — вернуть его нельзя. Создайте новое',
  completed: 'Событие уже прошло — менять его статус нельзя',
}

/**
 * Отмена события.
 *
 * Событие не удаляется: на него ссылаются брони и платежи, а история
 * нужна и для возвратов, и для разбора спорных случаев. Меняется только
 * статус.
 *
 * Вместе с событием отменяются все действующие брони — включая лист
 * ожидания. Оставить человека записанным на то, чего не будет, нельзя:
 * он увидит бронь в своём списке и придёт на корт.
 *
 * По оплаченным броням деньги возвращаются целиком — это делает
 * `cancelAllForEvent` в домене броней.
 */
export const cancel = async (id: string, actor: Actor): Promise<EventDetail> => {
  const event = await repo.findEventById(id)
  if (!event) throw new NotFoundError('Событие не найдено')
  if (!canManage(event, actor)) throw new ForbiddenError('Это не ваше событие')
  if (event.status === 'cancelled') throw new ConflictError('Событие уже отменено')

  await repo.updateEvent(id, { status: 'cancelled' })
  await cancelAllForEvent(id)

  return getById(id, actor)
}

/**
 * Перевести прошедшие события в completed.
 *
 * Вызывается раз в минуту из server.ts (см. lib/scheduler.ts). Без этого
 * сыгранная игра оставалась бы `published` навсегда: запись на неё закрыта
 * проверкой даты, но в каталоге и в профилях она числилась бы текущей.
 *
 * «Прошло» — значит игра закончилась (начало + длительность), а не началась:
 * идущее событие ещё не прошедшее. Черновики не трогаем — это дело автора.
 *
 * Каждое событие — в своей транзакции под блокировкой, с перепроверкой
 * статуса и времени. Поэтому функцию безопасно запускать параллельно с
 * нескольких экземпляров API. Вместе с событием закрываются брони, которые
 * так и не стали участием, — неоплаченные и лист ожидания.
 *
 * Возвращает число завершённых событий.
 */
export const completeFinishedEvents = async (now = new Date()): Promise<number> => {
  const ids = await repo.findFinishedPublishedEventIds(now, COMPLETE_BATCH_SIZE)
  let completed = 0

  for (const id of ids) {
    try {
      const closedBookings = await repo.transaction(async (tx) => {
        await repo.lockEvent(tx, id)

        const event = await repo.findEventTimingInTx(tx, id)
        if (!event || event.status !== 'published' || !isEventFinished(event, now)) return null

        await repo.setEventStatusInTx(tx, id, 'completed')
        return closeUnconfirmedBookings(tx, id, now)
      })

      if (closedBookings === null) continue
      completed += 1
      if (closedBookings > 0) {
        logger.info({ eventId: id, closedBookings }, 'Событие прошло — закрыты неподтверждённые брони')
      }
    } catch (error) {
      // Одно сломанное событие не должно останавливать остальные.
      logger.error({ err: error, eventId: id }, 'Не удалось завершить прошедшее событие')
    }
  }

  if (completed > 0) logger.info({ completed }, 'Прошедшие события переведены в completed')

  return completed
}
