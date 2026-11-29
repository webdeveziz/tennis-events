import { z } from 'zod'
import { EVENT_FORMATS, EVENT_STATUSES, PLAYER_LEVELS } from '../domain/enums.js'

/** Координаты площадки. Границы — реальные пределы широты и долготы. */
export const coordinatesSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
})

export const venueSchema = z.object({
  name: z.string().trim().min(2, 'Название площадки не короче 2 символов').max(120),
  address: z.string().trim().min(5, 'Укажите адрес').max(240),
  coordinates: coordinatesSchema,
})

/**
 * Поля события без межполевых проверок.
 *
 * Отдельная «голая» схема нужна из-за того, как устроен Zod: `.partial()`
 * нельзя применить к схеме, на которой уже висит `.refine()` — проверка
 * написана для полного объекта и на половине полей не имеет смысла.
 * Поэтому база живёт сама по себе, а условия навешиваются на создание и
 * на обновление по отдельности.
 */
const eventFieldsSchema = z.object({
  title: z.string().trim().min(3, 'Название не короче 3 символов').max(120),
  description: z.string().trim().min(10, 'Опишите турнир хотя бы в двух предложениях').max(4000),
  /** Начало события. ISO-8601 в UTC. */
  startsAt: z.iso.datetime({ message: 'Некорректная дата начала' }),
  /** Длительность в минутах — минутами, а не часами: полтора часа тоже бывает. */
  durationMinutes: z
    .number()
    .int()
    .min(30, 'Не меньше 30 минут')
    .max(8 * 60, 'Не больше 8 часов'),
  venue: venueSchema,
  /** Цена участия в копейках. 0 — бесплатное событие. */
  priceKopecks: z
    .number()
    .int('Цена указывается в копейках, целым числом')
    .min(0)
    .max(10_000_00, 'Не больше 10 000 ₽'),
  maxPlayers: z.number().int().min(2, 'Минимум два участника').max(64),
  level: z.enum(PLAYER_LEVELS, { error: 'Выберите уровень игроков' }),
  format: z.enum(EVENT_FORMATS, { error: 'Выберите формат события' }),
  status: z.enum(['draft', 'published'], { error: 'Статус может быть только черновиком или публикацией' }).default('published'),
})

/** Событие в прошлом создать нельзя. */
const startsInFuture = (startsAt: string): boolean => new Date(startsAt).getTime() > Date.now()

export const createEventSchema = eventFieldsSchema.refine(
  (data) => startsInFuture(data.startsAt),
  { message: 'Событие не может начинаться в прошлом', path: ['startsAt'] },
)

/**
 * Частичное обновление: те же поля, но все необязательные.
 * Дату проверяем только если её прислали — остальные поля можно править
 * и у события, которое уже началось.
 */
export const updateEventSchema = eventFieldsSchema
  .partial()
  .refine((data) => data.startsAt === undefined || startsInFuture(data.startsAt), {
    message: 'Событие не может начинаться в прошлом',
    path: ['startsAt'],
  })

export const eventFiltersSchema = z.object({
  search: z.string().trim().max(120).optional(),
  level: z.enum(PLAYER_LEVELS, { error: 'Неизвестный уровень' }).optional(),
  format: z.enum(EVENT_FORMATS, { error: 'Неизвестный формат' }).optional(),
  status: z.enum(EVENT_STATUSES, { error: 'Неизвестный статус' }).optional(),
  priceMin: z.coerce.number().int().min(0).optional(),
  priceMax: z.coerce.number().int().min(0).optional(),
  /** Только события, начинающиеся не раньше этого момента. */
  from: z.iso.datetime().optional(),
  to: z.iso.datetime().optional(),
  /**
   * Здесь нельзя писать z.coerce.boolean(): оно приводит значение по
   * правилам JavaScript, а в них непустая строка истинна — и 'false'
   * из адресной строки превратилось бы в true. Поэтому разбираем руками.
   */
  onlyAvailable: z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .transform((value) => value === true || value === 'true' || value === '1')
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(60).default(12),
  sort: z
    .enum(['startsAt', 'price', 'popularity'], {
      error: 'Сортировка бывает по дате, цене или популярности',
    })
    .default('startsAt'),
})

export type CreateEventInput = z.infer<typeof createEventSchema>
export type UpdateEventInput = z.infer<typeof updateEventSchema>
export type EventFilters = z.infer<typeof eventFiltersSchema>
export type Coordinates = z.infer<typeof coordinatesSchema>
export type Venue = z.infer<typeof venueSchema>
