/**
 * Форма события у организатора: перевод между полями формы и телом запроса.
 * Чистые функции.
 *
 * Форма плоская, а событие в API — нет: площадка вложена (`venue.name`,
 * `venue.coordinates.lat`), цена в копейках, а человек вводит рубли. Если
 * повторить в форме вложенность API, придётся вкладывать и ошибки полей, и
 * сброс ошибок. Проще держать форму плоской и переводить на границе — здесь.
 */

import type { EventFormat, PlayerLevel } from '@tennis/shared'

/** Значения формы. Пустое числовое поле antd отдаёт как null. */
export interface EventFormValues {
  title: string
  description: string
  /** Начало, ISO-строка. Компонент формы переводит её из/в значение календаря. */
  startsAt: string | null
  durationMinutes: number | null
  venueName: string
  venueAddress: string
  lat: number | null
  lng: number | null
  /** Цена в рублях — так её вводит человек. 0 — бесплатно. */
  priceRubles: number | null
  maxPlayers: number | null
  level: PlayerLevel | undefined
  format: EventFormat | undefined
}

/** Поля события в форме тела запроса — до проверки схемой, поэтому без строгих типов. */
export interface EventInputDraft {
  title: string
  description: string
  startsAt: string | undefined
  durationMinutes: number | undefined
  venue: {
    name: string
    address: string
    coordinates: { lat: number | undefined; lng: number | undefined }
  }
  priceKopecks: number | undefined
  maxPlayers: number | undefined
  level: PlayerLevel | undefined
  format: EventFormat | undefined
}

/** Событие из API — ровно то, что нужно форме. */
export interface EventSource {
  title: string
  description: string
  startsAt: string
  durationMinutes: number
  venue: { name: string; address: string; coordinates: { lat: number; lng: number } }
  priceKopecks: number
  maxPlayers: number
  level: PlayerLevel
  format: EventFormat
}

/** Пустая форма нового события: разумные значения там, где они есть. */
export const emptyEventForm = (): EventFormValues => ({
  title: '',
  description: '',
  startsAt: null,
  durationMinutes: 120,
  venueName: '',
  venueAddress: '',
  lat: null,
  lng: null,
  priceRubles: 0,
  maxPlayers: 8,
  level: undefined,
  format: undefined,
})

/**
 * Рубли → копейки. Округление нужно: 12.3 * 100 даёт 1229.9999999999998.
 * Цену при этом всё равно проверяет схема — здесь только перевод единиц.
 */
export const rublesToKopecks = (rubles: number): number => Math.round(rubles * 100)

const orUndefined = <T>(value: T | null): T | undefined => (value === null ? undefined : value)

/** Значения формы → тело запроса. Пустое поле уходит как undefined — его поймает схема. */
export const toEventInput = (values: EventFormValues): EventInputDraft => ({
  title: values.title,
  description: values.description,
  startsAt: orUndefined(values.startsAt),
  durationMinutes: orUndefined(values.durationMinutes),
  venue: {
    name: values.venueName,
    address: values.venueAddress,
    coordinates: { lat: orUndefined(values.lat), lng: orUndefined(values.lng) },
  },
  priceKopecks: values.priceRubles === null ? undefined : rublesToKopecks(values.priceRubles),
  maxPlayers: orUndefined(values.maxPlayers),
  level: values.level,
  format: values.format,
})

/** Событие из API → значения формы для правки. */
export const fromEvent = (event: EventSource): EventFormValues => ({
  title: event.title,
  description: event.description,
  startsAt: event.startsAt,
  durationMinutes: event.durationMinutes,
  venueName: event.venue.name,
  venueAddress: event.venue.address,
  lat: event.venue.coordinates.lat,
  lng: event.venue.coordinates.lng,
  priceRubles: event.priceKopecks / 100,
  maxPlayers: event.maxPlayers,
  level: event.level,
  format: event.format,
})

/**
 * Только изменённые поля — для правки.
 *
 * Отправлять событие целиком нельзя: сервер проверяет присланную дату
 * начала на «не в прошлом», и у уже начавшегося события нельзя было бы
 * поправить даже описание. Площадка сравнивается целиком — в API она одно
 * поле.
 */
export const changedFields = <T extends object>(before: T, after: T): Partial<T> => {
  const changed: Partial<T> = {}

  for (const key of Object.keys(after) as Array<keyof T>) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) changed[key] = after[key]
  }

  return changed
}

/**
 * Путь ошибки из схемы события → имя поля формы. Ошибка с незнакомым путём
 * остаётся на своём имени — форма её не покажет у поля, а страница покажет
 * общим сообщением.
 */
export const eventFormField = (path: ReadonlyArray<PropertyKey>): string => {
  const key = path.map(String).join('.')

  switch (key) {
    case 'venue.name':
      return 'venueName'
    case 'venue.address':
      return 'venueAddress'
    case 'venue.coordinates.lat':
      return 'lat'
    case 'venue.coordinates.lng':
      return 'lng'
    case 'priceKopecks':
      return 'priceRubles'
    default:
      return key
  }
}

/** Поля формы события — чтобы отличить ошибку поля от общей. */
export const EVENT_FORM_FIELDS: ReadonlyArray<keyof EventFormValues> = Object.keys(
  emptyEventForm(),
) as Array<keyof EventFormValues>
