import type { RequestHandler } from 'express'
import {
  bookingFiltersSchema,
  cancelBookingSchema,
  createBookingSchema,
  onsitePaymentSchema,
} from '@tennis/shared'
import { z } from 'zod'
import * as service from './bookings.service.js'

/**
 * HTTP-слой домена броней.
 *
 * Разобрал запрос → позвал сервис → вернул ответ. Решений здесь нет:
 * есть ли место, можно ли отменить, кто это видит — всё в сервисе.
 *
 * `req.user!` с восклицательным знаком — не небрежность: на всех этих
 * маршрутах стоит `requireAuth`, который без валидного токена до
 * обработчика не доходит. Восклицательный знак говорит TypeScript ровно
 * это: «здесь пользователь точно есть».
 */

const idParamSchema = z.object({ id: z.uuid('Некорректный идентификатор брони') })
const eventIdParamSchema = z.object({ eventId: z.uuid('Некорректный идентификатор события') })

export const create: RequestHandler = async (req, res) => {
  const input = createBookingSchema.parse(req.body)

  res.status(201).json(await service.create(input, req.user!))
}

export const listMine: RequestHandler = async (req, res) => {
  const filters = bookingFiltersSchema.parse(req.query)

  res.json(await service.listMine(filters, req.user!))
}

export const getById: RequestHandler = async (req, res) => {
  const { id } = idParamSchema.parse(req.params)

  res.json(await service.getById(id, req.user!))
}

export const cancel: RequestHandler = async (req, res) => {
  const { id } = idParamSchema.parse(req.params)
  /** Тела может не быть вовсе — причина отмены необязательна. */
  const input = cancelBookingSchema.parse(req.body ?? {})

  res.json(await service.cancel(id, input, req.user!))
}

export const listForEvent: RequestHandler = async (req, res) => {
  const { eventId } = eventIdParamSchema.parse(req.params)

  res.json(await service.listForEvent(eventId, req.user!))
}

export const markOnsitePayment: RequestHandler = async (req, res) => {
  const { id } = idParamSchema.parse(req.params)
  const input = onsitePaymentSchema.parse(req.body)

  res.json(await service.markOnsitePayment(id, input, req.user!))
}
