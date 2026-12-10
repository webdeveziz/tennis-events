import type { RequestHandler } from 'express'
import { paymentQuoteQuerySchema, startPaymentSchema } from '@tennis/shared'
import { z } from 'zod'
import { env } from '../../config/env.js'
import { renderMockCheckout } from './mockCheckoutPage.js'
import * as service from './payments.service.js'

/**
 * HTTP-слой домена платежей. Как и везде: разобрал вход, позвал сервис,
 * отдал ответ.
 */

const idParamSchema = z.object({ id: z.uuid('Некорректный идентификатор платежа') })

/** Идентификатор платежа у провайдера — чужой формат, проверяем лишь, что он разумный. */
const providerIdParamSchema = z.object({
  providerPaymentId: z.string().regex(/^[\w-]{1,100}$/, 'Некорректный идентификатор'),
})

const mockOutcomeSchema = z.object({ outcome: z.enum(['succeeded', 'failed']) })

export const quote: RequestHandler = async (req, res) => {
  const { bookingId } = paymentQuoteQuerySchema.parse(req.query)

  res.json(await service.getQuote(bookingId, req.user!))
}

export const start: RequestHandler = async (req, res) => {
  const input = startPaymentSchema.parse(req.body)

  res.status(201).json(await service.start(input, req.user!))
}

export const getById: RequestHandler = async (req, res) => {
  const { id } = idParamSchema.parse(req.params)

  res.json(await service.getById(id, req.user!))
}

/**
 * 202 Accepted, а не 200: запрос на возврат принят, но деньги ещё не
 * вернулись — статус `refunded` появится позже, с вебхуком.
 */
export const refund: RequestHandler = async (req, res) => {
  const { id } = idParamSchema.parse(req.params)

  res.status(202).json(await service.refundPayment(id))
}

/**
 * Вебхук провайдера. Ответ — пустой 200: провайдеру важен только код.
 * Если сервис бросит ошибку, общий обработчик вернёт 4xx/5xx, и провайдер
 * повторит уведомление позже.
 */
export const webhook: RequestHandler = async (req, res) => {
  await service.handleWebhook(req.body)

  res.status(200).end()
}

export const mockCheckoutPage: RequestHandler = (req, res) => {
  const { providerPaymentId } = providerIdParamSchema.parse(req.params)
  const checkout = service.getMockCheckout(providerPaymentId)

  /**
   * Своя политика безопасности для этой страницы. Общая (из helmet)
   * разрешает форме отправляться только на тот же адрес, а после
   * нажатия кнопки браузер уходит на фронтенд — другой адрес. Без этого
   * Chrome молча не выполнит переход.
   */
  res.setHeader(
    'Content-Security-Policy',
    `default-src 'none'; style-src 'unsafe-inline'; form-action 'self' ${new URL(env.APP_PUBLIC_URL).origin}`,
  )
  res.type('html').send(renderMockCheckout(checkout))
}

export const mockCheckoutSubmit: RequestHandler = (req, res) => {
  const { providerPaymentId } = providerIdParamSchema.parse(req.params)
  const { outcome } = mockOutcomeSchema.parse(req.body)

  // 303: после POST браузер должен перейти по адресу GET-запросом.
  res.redirect(303, service.completeMockCheckout(providerPaymentId, outcome))
}
