import type { Prisma } from '@prisma/client'
import { SEAT_HOLDING_STATUSES } from '@tennis/shared'
import { prisma } from '../../db/prisma.js'
import type { BookingRow, BookingWithEvent, BookingWithUser, EventRow } from './dto/booking.dto.js'

/**
 * Доступ к данным домена броней.
 *
 * Единственное место домена, где есть `prisma`. Бизнес-правил здесь нет:
 * функции принимают готовые условия и возвращают строки.
 *
 * Отличие от репозитория событий: почти все функции первым аргументом
 * принимают `tx`. Что это такое — объяснено ниже, у `transaction`.
 */

/** Брони, которые занимают место. */
const holdingSeat = { status: { in: [...SEAT_HOLDING_STATUSES] } }

/**
 * Клиент внутри транзакции.
 *
 * Выглядит как обычный `prisma`, но все запросы, сделанные через него,
 * попадают в одну транзакцию. Поэтому функции ниже принимают его
 * аргументом: одна и та же функция работает и внутри транзакции, и
 * снаружи — надо лишь передать нужный клиент.
 */
export type Tx = Prisma.TransactionClient

/**
 * Транзакция — несколько запросов, которые база выполняет как один.
 * Либо применяется всё, либо не применяется ничего.
 *
 * Почему эта функция живёт в репозитории, хотя по правилам проекта
 * транзакциями управляет сервис. Правило про `prisma.` только в
 * репозитории важнее: здесь остаётся один вызов `$transaction`, а что
 * именно внутри неё происходит и в каком порядке — решает сервис,
 * передавая сюда свою функцию. Границу транзакции задаёт сервис, доступ
 * к базе остаётся за репозиторием.
 */
export const transaction = <T>(fn: (tx: Tx) => Promise<T>): Promise<T> => prisma.$transaction(fn)

/**
 * Взять событие на блокировку до конца транзакции.
 *
 * ЭТО САМОЕ ВАЖНОЕ МЕСТО МОДУЛЯ.
 *
 * Без блокировки запись на последнее место ломается так. Два игрока
 * жмут «записаться» одновременно, сервер обрабатывает запросы в двух
 * параллельных процессах:
 *
 *   процесс A: мест 8, занято 7 → можно
 *   процесс B: мест 8, занято 7 → можно      (A ещё не успел записать)
 *   процесс A: записал бронь                 → занято 8
 *   процесс B: записал бронь                 → занято 9
 *
 * Оба посчитали места ДО того, как другой записался. Проверка прошла у
 * обоих, и на 8 мест продано 9. Такие ошибки почти не ловятся вручную:
 * чтобы воспроизвести, нужны два запроса в одну и ту же миллисекунду.
 *
 * `SELECT ... FOR UPDATE` закрывает это. Первая транзакция, добравшаяся
 * до строки события, помечает её своей; вторая на этой же строке
 * ОСТАНАВЛИВАЕТСЯ и ждёт, пока первая завершится. То есть пересчёт мест
 * и запись брони для одного события выполняются строго по очереди.
 *
 * Блокируется именно событие, а не брони: брони на момент проверки ещё
 * не существует, блокировать нечего. Событие — это общий ресурс, за
 * который идёт гонка.
 *
 * Разные события друг друга не ждут: блокировка на строку, а не на
 * таблицу.
 *
 * Пустой результат означает, что события нет.
 */
export const lockEvent = async (tx: Tx, eventId: string): Promise<boolean> => {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM "Event" WHERE id = ${eventId}::uuid FOR UPDATE
  `

  return rows.length > 0
}

export const findEvent = (tx: Tx, eventId: string): Promise<EventRow | null> =>
  tx.event.findUnique({ where: { id: eventId } })

/**
 * То же самое, но без транзакции — для проверок, где блокировка не нужна.
 * Отдельная функция, а не аргумент по умолчанию: так в коде сразу видно,
 * идёт ли запрос под блокировкой.
 */
export const findEventById = (eventId: string): Promise<EventRow | null> =>
  prisma.event.findUnique({ where: { id: eventId } })

/** Сколько мест занято сейчас. Считается по броням, счётчика в таблице нет. */
export const countHeldSeats = (tx: Tx, eventId: string): Promise<number> =>
  tx.booking.count({ where: { eventId, ...holdingSeat } })

export const findBookingOfUser = (
  tx: Tx,
  eventId: string,
  userId: string,
): Promise<BookingRow | null> =>
  tx.booking.findUnique({ where: { eventId_userId: { eventId, userId } } })

export const createBooking = (tx: Tx, data: Prisma.BookingCreateInput): Promise<BookingRow> =>
  tx.booking.create({ data })

export const updateBooking = (
  tx: Tx,
  id: string,
  data: Prisma.BookingUpdateInput,
): Promise<BookingRow> => tx.booking.update({ where: { id }, data })

/** Первый в очереди ожидания. Очередь — по времени записи, без исключений. */
export const findFirstWaitlisted = (tx: Tx, eventId: string): Promise<BookingRow | null> =>
  tx.booking.findFirst({
    where: { eventId, status: 'waitlisted' },
    orderBy: { createdAt: 'asc' },
  })

/**
 * Что всегда подтягивается вместе с бронью.
 *
 * Событие нужно целиком: бронь без события бесполезна в интерфейсе.
 * `_count` с фильтром — занятые места, тем же запросом.
 * Платёж берётся последний: их может быть несколько, если первая
 * попытка оплаты не прошла.
 */
const bookingInclude = {
  event: {
    include: {
      organizer: true,
      _count: { select: { bookings: { where: holdingSeat } } },
    },
  },
  payments: { orderBy: { createdAt: 'desc' }, take: 1 },
} satisfies Prisma.BookingInclude

export const findBookingById = (id: string): Promise<BookingWithEvent | null> =>
  prisma.booking.findUnique({ where: { id }, include: bookingInclude })

export const findBookingsOfUser = async (params: {
  where: Prisma.BookingWhereInput
  skip: number
  take: number
}): Promise<{ items: BookingWithEvent[]; total: number }> => {
  const [items, total] = await prisma.$transaction([
    prisma.booking.findMany({
      where: params.where,
      orderBy: { createdAt: 'desc' },
      skip: params.skip,
      take: params.take,
      include: bookingInclude,
    }),
    prisma.booking.count({ where: params.where }),
  ])

  return { items, total }
}

/**
 * Что подтягивается к брони в списке записавшихся: игрок и успешные платежи.
 * Платежи — только идентификаторы: организатору нужен факт «оплачено на
 * сайте», а не суммы и сырые вебхуки.
 */
const bookingWithUserInclude = {
  user: true,
  payments: { where: { status: 'succeeded' }, select: { id: true } },
} satisfies Prisma.BookingInclude

/** Все записавшиеся на событие — для организатора. */
export const findBookingsOfEvent = (eventId: string): Promise<BookingWithUser[]> =>
  prisma.booking.findMany({
    where: { eventId },
    orderBy: { createdAt: 'asc' },
    include: bookingWithUserInclude,
  })

/**
 * Одна бронь в виде строки списка записавшихся — внутри транзакции: её
 * перечитывают под блокировкой события перед отметкой оплаты.
 */
export const findBookingWithUser = (tx: Tx, id: string): Promise<BookingWithUser | null> =>
  tx.booking.findUnique({ where: { id }, include: bookingWithUserInclude })

/**
 * Очередь ожидания сразу по нескольким событиям.
 *
 * Нужна, чтобы показать «вы третий в очереди». Позицию можно было бы
 * считать отдельным запросом на каждую бронь, но тогда список из двадцати
 * броней стоил бы двадцать запросов — тот самый «запрос N+1». Здесь
 * очередь всех нужных событий забирается разом, а номера расставляются
 * в памяти.
 */
export const findWaitlistOrder = (
  eventIds: string[],
): Promise<Array<{ id: string; eventId: string }>> =>
  prisma.booking.findMany({
    where: { eventId: { in: eventIds }, status: 'waitlisted' },
    orderBy: { createdAt: 'asc' },
    select: { id: true, eventId: true },
  })

/**
 * Отменить все действующие брони события. Вызывается при отмене самого
 * события: оставлять людей записанными на то, чего не будет, нельзя.
 *
 * Возвращает число затронутых броней (сервис пишет его в лог) и список
 * тех, что были оплачены, — им нужно вернуть деньги. Ещё — всех затронутых:
 * им уходит уведомление об отмене события. Вызывать внутри
 * транзакции с блокировкой события, иначе бронь, оплаченная между двумя
 * запросами ниже, потеряется из списка.
 */
export const cancelActiveBookingsOfEvent = async (
  tx: Tx,
  eventId: string,
  reason: string,
): Promise<{
  count: number
  paidBookingIds: string[]
  /** Кого затронула отмена — им нужно уведомление. */
  cancelled: Array<{ id: string; userId: string }>
}> => {
  const active = await tx.booking.findMany({
    where: { eventId, status: { in: ['pending', 'paid', 'waitlisted'] } },
    select: { id: true, userId: true, status: true },
  })

  const { count } = await tx.booking.updateMany({
    where: { eventId, status: { in: ['pending', 'paid', 'waitlisted'] } },
    data: { status: 'cancelled', cancelledAt: new Date(), cancelledReason: reason },
  })

  return {
    count,
    paidBookingIds: active
      .filter((booking) => booking.status === 'paid')
      .map((booking) => booking.id),
    cancelled: active.map(({ id, userId }) => ({ id, userId })),
  }
}

/** Попытки оплаты, которые ещё могут закончиться списанием. */
const IN_FLIGHT_PAYMENT = {
  status: { in: ['pending', 'processing'] },
} satisfies Prisma.PaymentWhereInput

/**
 * Кандидаты на отмену по сроку оплаты: бронь ждёт оплаты, срок прошёл, и
 * нет свежей попытки оплаты (человек, возможно, сейчас на странице банка).
 *
 * Это только кандидаты: каждый перепроверяется под блокировкой события —
 * между этим запросом и отменой бронь могли успеть оплатить.
 */
export const findOverduePendingBookings = (
  now: Date,
  graceSince: Date,
  take: number,
): Promise<Array<{ id: string; eventId: string }>> =>
  prisma.booking.findMany({
    where: {
      status: 'pending',
      paymentDueAt: { lte: now },
      payments: { none: { ...IN_FLIGHT_PAYMENT, createdAt: { gt: graceSince } } },
    },
    select: { id: true, eventId: true },
    orderBy: { paymentDueAt: 'asc' },
    take,
  })

export const findBookingWithEventInTx = (tx: Tx, id: string) =>
  tx.booking.findUnique({ where: { id }, include: { event: true } })

/** Есть ли у брони попытка оплаты, начатая после `since` и ещё не завершённая. */
export const hasFreshInFlightPayment = async (
  tx: Tx,
  bookingId: string,
  since: Date,
): Promise<boolean> =>
  (await tx.payment.count({
    where: { bookingId, ...IN_FLIGHT_PAYMENT, createdAt: { gt: since } },
  })) > 0

/**
 * Закрыть брони, которые после игры уже ничего не значат: неоплаченные и
 * лист ожидания. Оплаченные не трогаем — это история участия.
 */
export const closeUnconfirmedBookingsOfEvent = async (
  tx: Tx,
  eventId: string,
  reason: string,
  at: Date,
): Promise<number> => {
  const { count } = await tx.booking.updateMany({
    where: { eventId, status: { in: ['pending', 'waitlisted'] } },
    data: { status: 'cancelled', cancelledAt: at, cancelledReason: reason },
  })
  return count
}

/**
 * Брони, которым пора напомнить про срок оплаты: ждут оплаты, срок истекает
 * в ближайшие минуты, напоминание ещё не отправлялось.
 */
export const findBookingsDueForReminder = (
  now: Date,
  until: Date,
  take: number,
): Promise<Array<{ id: string }>> =>
  prisma.booking.findMany({
    where: {
      status: 'pending',
      paymentReminderSentAt: null,
      paymentDueAt: { gt: now, lte: until },
    },
    select: { id: true },
    orderBy: { paymentDueAt: 'asc' },
    take,
  })

/**
 * Отметить, что напоминание отправлено, — атомарно. Условие повторяется в
 * UPDATE, поэтому при запуске с нескольких экземпляров API напоминание
 * получит только один: второй UPDATE изменит ноль строк.
 */
export const claimPaymentReminder = async (tx: Tx, id: string, now: Date): Promise<boolean> => {
  const { count } = await tx.booking.updateMany({
    where: { id, status: 'pending', paymentReminderSentAt: null, paymentDueAt: { gt: now } },
    data: { paymentReminderSentAt: now },
  })
  return count > 0
}

/**
 * Брони, ждущие оплаты, — сразу в «место закреплено». Для события, которое
 * стало бесплатным: платить нечего, а срок оплаты иначе отменил бы их.
 */
/**
 * Все брони, ждущие оплаты, — в «место закреплено». При переходе на оплату на
 * месте: онлайн-оплата выключена, и срок оплаты иначе отменил бы их.
 */
export const confirmAllPendingBookings = async (): Promise<number> => {
  const { count } = await prisma.booking.updateMany({
    where: { status: 'pending' },
    data: { status: 'paid', paymentDueAt: null },
  })
  return count
}

export const confirmPendingBookingsOfEvent = async (tx: Tx, eventId: string): Promise<number> => {
  const { count } = await tx.booking.updateMany({
    where: { eventId, status: 'pending' },
    data: { status: 'paid', paymentDueAt: null },
  })
  return count
}
