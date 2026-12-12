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
export const BOOKINGS_PAGE_SIZE = 10
export const ORGANIZER_EVENTS_PAGE_SIZE = 20

/**
 * Ожидание подтверждения оплаты на экране брони: раз в 2 секунды, не
 * дольше минуты. Обычно вебхук приходит за секунды; если за минуту его
 * нет, честнее сказать «ещё не подтверждено», чем крутить бесконечно.
 */
export const PAYMENT_POLL_INTERVAL_MS = 2_000
export const PAYMENT_POLL_ATTEMPTS = 30

/**
 * Как часто колокольчик спрашивает сервер о новых уведомлениях. Чаще не
 * нужно: срочное (место из очереди) дублируется письмом.
 */
export const NOTIFICATIONS_POLL_INTERVAL_MS = 30_000
