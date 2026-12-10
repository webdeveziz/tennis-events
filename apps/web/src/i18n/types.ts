import type { ru } from './locales/ru'

/**
 * Форма словаря: те же ключи, что в ru.ts, но значения — любые строки.
 * `as const` в ru.ts сузил бы значения до конкретных русских фраз, и
 * английский словарь не прошёл бы проверку типов.
 */
type Widen<T> = { [K in keyof T]: T[K] extends string ? string : Widen<T[K]> }

export type Dictionary = Widen<typeof ru>
