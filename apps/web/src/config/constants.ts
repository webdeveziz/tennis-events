/**
 * Константы приложения.
 */

/**
 * Базовый адрес API. Относительный: в разработке запросы на /api
 * проксирует Vite (см. vite.config.ts), в продакшене фронтенд и API
 * живут под одним доменом. Для браузера это один origin — иначе
 * httpOnly-кука с refresh-токеном не долетала бы до сервера.
 */
export const API_BASE_URL = '/api'

export const SUPPORTED_LANGUAGES = ['ru', 'en'] as const
export type Language = (typeof SUPPORTED_LANGUAGES)[number]
export const DEFAULT_LANGUAGE: Language = 'ru'

/** Ключ в localStorage, где запоминается выбранный язык. */
export const LANGUAGE_STORAGE_KEY = 'te_language'

export const CATALOG_PAGE_SIZE = 12
