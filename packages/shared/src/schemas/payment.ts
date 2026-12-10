import { z } from 'zod'
import { PAYMENT_METHODS } from '../domain/enums.js'

/**
 * Начало оплаты существующей брони.
 *
 * Клиент сообщает, ЧТО оплачивает и КАК, — и только. Суммы здесь нет и быть
 * не может: её считает сервер по цене события и выбранному способу.
 */
export const startPaymentSchema = z.object({
  bookingId: z.uuid('Некорректный идентификатор брони'),
  method: z.enum(PAYMENT_METHODS, { error: 'Выберите способ оплаты' }),
  /**
   * Куда вернуть пользователя после оплаты — путь внутри приложения.
   * Сервер приклеивает его к своему адресу фронтенда, поэтому увести
   * пользователя на чужой сайт через это поле нельзя. Двойной слеш в начале
   * всё равно запрещён: браузер прочитал бы `//evil.example` как адрес
   * другого сайта, и лучше не полагаться на то, что склейка это спасёт.
   */
  returnPath: z
    .string()
    .trim()
    .max(200)
    .regex(/^\/(?!\/)[\w\-/?=&.]*$/, 'Ожидается относительный путь')
    .optional(),
})

/** Расчёт суммы к оплате по всем способам — до того, как игрок выбрал. */
export const paymentQuoteQuerySchema = z.object({
  bookingId: z.uuid('Некорректный идентификатор брони'),
})

export type StartPaymentInput = z.infer<typeof startPaymentSchema>
export type PaymentQuoteQuery = z.infer<typeof paymentQuoteQuerySchema>
