import type { Prisma } from '@prisma/client'
import { SEAT_HOLDING_STATUSES } from '@tennis/shared'
import { prisma } from '../../db/prisma.js'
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

export const updateEvent = (
  id: string,
  data: Prisma.EventUpdateInput,
): Promise<EventWithCount> => prisma.event.update({ where: { id }, data, include: listInclude })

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
