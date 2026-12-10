import express, { Router } from 'express'
import { env } from '../../config/env.js'
import { requireAuth, requireRole } from '../../middleware/auth.js'
import * as controller from './payments.controller.js'

/**
 * Маршруты домена платежей.
 *
 * Здесь три сорта адресов, и у каждого своя защита:
 *
 *  - для игрока (quote, start, просмотр) — `requireAuth`, а что именно
 *    можно этому пользователю, решает сервис;
 *  - для администратора (повтор возврата) — ещё и `requireRole('admin')`;
 *  - для провайдера (webhook) — БЕЗ входа: провайдер не умеет логиниться.
 *    Его защита — в сервисе: телу вебхука не верим и переспрашиваем
 *    статус у провайдера сами.
 *
 * Порядок снова важен: `/quote` и `/webhook` объявлены до `/:id`.
 */

export const paymentRoutes = Router()

paymentRoutes.post('/webhook', controller.webhook)

/**
 * «Платёжная страница» заглушки — только при PAYMENT_PROVIDER=mock.
 * С настоящим провайдером этих адресов просто не существует.
 *
 * Форма на ней отправляется обычным HTML-способом (urlencoded), а не
 * JSON, — поэтому здесь свой разборщик тела, только для этого маршрута.
 */
if (env.PAYMENT_PROVIDER === 'mock') {
  paymentRoutes.get('/mock-checkout/:providerPaymentId', controller.mockCheckoutPage)
  paymentRoutes.post(
    '/mock-checkout/:providerPaymentId',
    express.urlencoded({ extended: false, limit: '1kb' }),
    controller.mockCheckoutSubmit,
  )
}

/** Сумма к оплате по всем способам: `?bookingId=…`. */
paymentRoutes.get('/quote', requireAuth, controller.quote)

/** Начать оплату брони. */
paymentRoutes.post('/', requireAuth, controller.start)

paymentRoutes.get('/:id', requireAuth, controller.getById)

/** Повторить возврат, если автоматический не прошёл. */
paymentRoutes.post('/:id/refund', requireAuth, requireRole('admin'), controller.refund)
