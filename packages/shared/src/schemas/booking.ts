import { z } from 'zod'
import { BOOKING_STATUSES, PAYMENT_METHODS } from '../domain/enums.js'

/**
 * Создание брони.
 *
 * Обрати внимание: здесь НЕТ цены. Сумму считает сервер по событию и выбранному
 * способу оплаты. Клиент сообщает только намерение.
 *
 * Статуса здесь тоже нет. Попадёт игрок на место или в лист ожидания —
 * решает сервер, пересчитав занятые места. Если бы статус присылал клиент,
 * в лист ожидания никто бы никогда не попал.
 */
export const createBookingSchema = z.object({
  eventId: z.uuid('Некорректный идентификатор события'),
  notes: z.string().trim().max(500, 'Комментарий не длиннее 500 символов').optional(),
})

export const cancelBookingSchema = z.object({
  reason: z.string().trim().max(500, 'Причина не длиннее 500 символов').optional(),
})

/** Фильтры списка своих броней. */
export const bookingFiltersSchema = z.object({
  status: z.enum(BOOKING_STATUSES, { error: 'Неизвестный статус брони' }).optional(),
  /**
   * `upcoming` — только брони на события, которые ещё не начались.
   * Разбор строки руками по той же причине, что и в фильтрах событий:
   * z.coerce.boolean() считает истиной любую непустую строку, включая 'false'.
   */
  upcoming: z
    .union([z.boolean(), z.enum(['true', 'false', '1', '0'])])
    .transform((value) => value === true || value === 'true' || value === '1')
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(60).default(12),
})

/**
 * Начало оплаты существующей брони. Клиент выбирает способ — и только.
 */
export const startPaymentSchema = z.object({
  method: z.enum(PAYMENT_METHODS, { error: 'Выберите способ оплаты' }),
  /** Куда вернуть пользователя после оплаты. Проверяется на совпадение с доменом приложения. */
  returnPath: z
    .string()
    .trim()
    .max(200)
    .regex(/^\/[\w\-/?=&.]*$/, 'Ожидается относительный путь')
    .optional(),
})

export type CreateBookingInput = z.infer<typeof createBookingSchema>
export type CancelBookingInput = z.infer<typeof cancelBookingSchema>
export type BookingFilters = z.infer<typeof bookingFiltersSchema>
export type StartPaymentInput = z.infer<typeof startPaymentSchema>
