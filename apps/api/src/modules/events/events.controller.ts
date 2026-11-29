import type { Request, RequestHandler } from 'express'
import { createEventSchema, eventFiltersSchema, updateEventSchema } from '@tennis/shared'
import { z } from 'zod'
import * as service from './events.service.js'
import type { Actor } from './events.service.js'

/**
 * HTTP-слой домена событий.
 *
 * Разобрал запрос → позвал сервис → вернул ответ. Решения «можно ли»
 * принимаются в сервисе: контроллер лишь передаёт ему, кто пришёл.
 */

/** Идентификаторы в адресе проверяем как всё остальное — схемой. */
const idParamSchema = z.object({ id: z.uuid('Некорректный идентификатор события') })

/**
 * Кто делает запрос. `requireAuth` кладёт пользователя в `req.user`,
 * `optionalAuth` — кладёт или не кладёт. Гость — null.
 */
const actorOf = (req: Request): Actor | null => req.user ?? null

export const list: RequestHandler = async (req, res) => {
  /**
   * Фильтры приходят строками в адресе: ?level=beginner&page=2.
   * Схема и проверяет их, и приводит к числам, и подставляет значения
   * по умолчанию — дальше в сервис уходит уже нормальный объект.
   */
  const filters = eventFiltersSchema.parse(req.query)

  res.json(await service.list(filters))
}

export const listOwn: RequestHandler = async (req, res) => {
  const filters = eventFiltersSchema.parse(req.query)

  res.json(await service.listOwn(filters, req.user!.id))
}

export const getById: RequestHandler = async (req, res) => {
  const { id } = idParamSchema.parse(req.params)

  res.json(await service.getById(id, actorOf(req)))
}

export const create: RequestHandler = async (req, res) => {
  const input = createEventSchema.parse(req.body)

  res.status(201).json(await service.create(input, req.user!))
}

export const update: RequestHandler = async (req, res) => {
  const { id } = idParamSchema.parse(req.params)
  const input = updateEventSchema.parse(req.body)

  res.json(await service.update(id, input, req.user!))
}

export const cancel: RequestHandler = async (req, res) => {
  const { id } = idParamSchema.parse(req.params)

  res.json(await service.cancel(id, req.user!))
}
