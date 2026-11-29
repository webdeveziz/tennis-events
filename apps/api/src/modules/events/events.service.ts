import type { Prisma } from '@prisma/client'
import type {
  CreateEventInput,
  EventDetail,
  EventFilters,
  EventListItem,
  Paginated,
  UpdateEventInput,
  UserRole,
} from '@tennis/shared'
import { ConflictError, ForbiddenError, NotFoundError } from '../../errors/AppError.js'
import * as repo from './events.repository.js'
import { toEventDetail, toEventListItem } from './dto/event.dto.js'

/**
 * Логика домена событий.
 *
 * Два правила, которые задают всё остальное:
 *
 *  1. Черновик видит только его автор. Каталог показывает опубликованное.
 *  2. Править событие может автор или администратор. Проверка роли живёт
 *     здесь, а не в интерфейсе: скрытая кнопка защитой не является.
 */

/** Кто совершает действие. Гость — null. */
export interface Actor {
  id: string
  role: UserRole
}

const canManage = (event: { organizerId: string }, actor: Actor): boolean =>
  actor.role === 'admin' || event.organizerId === actor.id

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

  /**
   * Сократить число мест ниже уже занятых нельзя: это оставило бы
   * оплативших людей без места и без объяснения.
   */
  if (input.maxPlayers !== undefined && input.maxPlayers < event._count.bookings) {
    throw new ConflictError(
      `Мест не может быть меньше, чем уже занято (${event._count.bookings})`,
      { maxPlayers: 'Меньше, чем уже занято' },
    )
  }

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

  await repo.updateEvent(id, data)

  return getById(id, actor)
}

/**
 * Отмена события.
 *
 * Событие не удаляется: на него ссылаются брони и платежи, а история
 * нужна и для возвратов, и для разбора спорных случаев. Меняется только
 * статус.
 *
 * TODO: когда появится модуль платежей — отменять брони и ставить
 * оплаченные в очередь на возврат. Сейчас отмена события статусы броней
 * не трогает.
 */
export const cancel = async (id: string, actor: Actor): Promise<EventDetail> => {
  const event = await repo.findEventById(id)
  if (!event) throw new NotFoundError('Событие не найдено')
  if (!canManage(event, actor)) throw new ForbiddenError('Это не ваше событие')
  if (event.status === 'cancelled') throw new ConflictError('Событие уже отменено')

  await repo.updateEvent(id, { status: 'cancelled' })

  return getById(id, actor)
}
