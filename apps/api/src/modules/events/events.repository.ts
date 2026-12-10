import type { Prisma } from '@prisma/client'
import type { EventStatus } from '@tennis/shared'
import { RELEASED_STATUSES, SEAT_HOLDING_STATUSES } from '@tennis/shared'
import { prisma } from '../../db/prisma.js'
import type { Tx } from '../bookings/bookings.repository.js'
import type { EventWithCount, EventWithParticipants } from './dto/event.dto.js'

/**
 * Доступ к данным домена событий.
 *
 * Единственное место домена, где есть `prisma`. Бизнес-правил здесь нет:
 * функции принимают готовые условия и возвращают строки.
 */

/** Брони, которые занимают место. Одно определение на весь модуль. */
const holdingSeat = { status: { in: [...SEAT_HOLDING_STATUSES] } }

/**
 * Что всегда подтягивается вместе с событием.
 *
 * `_count` с фильтром — это COUNT в том же SQL-запросе, а не отдельный
 * поход в базу на каждое событие списка. Без него получился бы классический
 * «запрос N+1»: один запрос за списком и по одному за счётчиком к каждой
 * строке.
 */
const listInclude = {
  organizer: true,
  _count: { select: { bookings: { where: holdingSeat } } },
} satisfies Prisma.EventInclude

const detailInclude = {
  ...listInclude,
  bookings: { include: { user: true }, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.EventInclude

export const findEvents = async (params: {
  where: Prisma.EventWhereInput
  orderBy: Prisma.EventOrderByWithRelationInput
  skip: number
  take: number
}): Promise<{ items: EventWithCount[]; total: number }> => {
  /**
   * Список и общее количество считаются в одной транзакции: иначе между
   * двумя запросами может появиться новое событие, и пагинация съедет —
   * пользователь увидит одну и ту же карточку на двух страницах.
   */
  const [items, total] = await prisma.$transaction([
    prisma.event.findMany({
      where: params.where,
      orderBy: params.orderBy,
      skip: params.skip,
      take: params.take,
      include: listInclude,
    }),
    prisma.event.count({ where: params.where }),
  ])

  return { items, total }
}

export const findEventById = (id: string): Promise<EventWithParticipants | null> =>
  prisma.event.findUnique({ where: { id }, include: detailInclude })

export const createEvent = (data: Prisma.EventCreateInput): Promise<EventWithCount> =>
  prisma.event.create({ data, include: listInclude })

/**
 * Транзакция и блокировка события — те же, что у записи на событие.
 *
 * Правка события, которая зависит от броней (сколько мест занято, есть ли
 * записавшиеся), должна вставать в одну очередь с записью: иначе игрок мог
 * бы записаться ровно между проверкой «никто не записан» и снятием события
 * с публикации. Блокировка — на строку события, поэтому функция одна на все
 * модули, а не своя в каждом.
 */
export { lockEvent, transaction } from '../bookings/bookings.repository.js'
export type { Tx } from '../bookings/bookings.repository.js'

/** Брони, которые ещё что-то значат для игрока: ждут оплаты, оплачены или в очереди. */
const activeBooking = { status: { notIn: [...RELEASED_STATUSES] } }

/** Состояние события, от которого зависит правка, — перечитывается под блокировкой. */
export const findEventStateInTx = async (
  tx: Tx,
  id: string,
): Promise<{ status: EventStatus; heldSeats: number; activeBookings: number } | null> => {
  const event = await tx.event.findUnique({ where: { id }, select: { status: true } })
  if (!event) return null

  const [heldSeats, activeBookings] = await Promise.all([
    tx.booking.count({ where: { eventId: id, ...holdingSeat } }),
    tx.booking.count({ where: { eventId: id, ...activeBooking } }),
  ])

  return { status: event.status, heldSeats, activeBookings }
}

export const updateEvent = (
  id: string,
  data: Prisma.EventUpdateInput,
): Promise<EventWithCount> => prisma.event.update({ where: { id }, data, include: listInclude })

export const updateEventInTx = (
  tx: Tx,
  id: string,
  data: Prisma.EventUpdateInput,
): Promise<EventWithCount> => tx.event.update({ where: { id }, data, include: listInclude })

/**
 * Идентификаторы будущих событий, где мест уже нет.
 *
 * Почему отдельным запросом. Условие «занятых мест меньше, чем maxPlayers»
 * сравнивает агрегат с полем строки — такое Prisma выразить не умеет, это
 * HAVING в чистом SQL. Поэтому сначала забираем список заполненных событий,
 * а потом исключаем их из основного запроса через `id: { notIn: ... }`.
 *
 * Список остаётся коротким: берутся только события в будущем, а полных
 * среди них единицы. Прошедшие события в фильтр «есть места» не попадают
 * по смыслу.
 */
export const findFullFutureEventIds = async (): Promise<string[]> => {
  const rows = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT e.id
    FROM "Event" e
    JOIN "Booking" b ON b."eventId" = e.id AND b.status IN ('pending', 'paid')
    WHERE e."startsAt" >= NOW()
    GROUP BY e.id, e."maxPlayers"
    HAVING COUNT(b.id) >= e."maxPlayers"
  `

  return rows.map((row) => row.id)
}

/**
 * Опубликованные события, игра в которых уже закончилась.
 *
 * Сырой SQL, потому что условие «начало + длительность ≤ сейчас» складывает
 * два поля строки — такое Prisma в where выразить не умеет. Индекс по
 * (status, startsAt) отсекает почти всё ещё до сложения.
 */
export const findFinishedPublishedEventIds = async (now: Date, take: number): Promise<string[]> => {
  const rows = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM "Event"
    WHERE status = 'published'
      AND "startsAt" <= ${now}
      AND "startsAt" + make_interval(mins => "durationMinutes") <= ${now}
    ORDER BY "startsAt"
    LIMIT ${take}
  `
  return rows.map((row) => row.id)
}

/** Время и статус события — перечитываются под блокировкой. */
export const findEventTimingInTx = (tx: Tx, id: string) =>
  tx.event.findUnique({
    where: { id },
    select: { status: true, startsAt: true, durationMinutes: true },
  })

export const setEventStatusInTx = (tx: Tx, id: string, status: EventStatus) =>
  tx.event.update({ where: { id }, data: { status } })
