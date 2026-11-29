import { z } from 'zod'
import { PAYMENT_METHODS } from '../domain/enums.js'

/**
 * Создание брони.
 *
 * Обрати внимание: здесь НЕТ цены. Сумму считает сервер по событию и выбранному
 * способу оплаты. Клиент сообщает только намерение.
 */
export const createBookingSchema = z.object({
  eventId: z.uuid(),
  notes: z.string().trim().max(500).optional(),
})

export const cancelBookingSchema = z.object({
  reason: z.string().trim().max(500).optional(),
})

/**
 * Начало оплаты существующей брони. Клиент выбирает способ — и только.
 */
export const startPaymentSchema = z.object({
  method: z.enum(PAYMENT_METHODS),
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
export type StartPaymentInput = z.infer<typeof startPaymentSchema>
