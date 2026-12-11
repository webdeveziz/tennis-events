import type { RequestHandler } from 'express'
import { z } from 'zod'
import { renderDevMailbox } from './devMailboxPage.js'
import * as service from './notifications.service.js'

/** HTTP-слой уведомлений: разобрал вход, позвал сервис, отдал ответ. */

const idParamSchema = z.object({ id: z.uuid('Некорректный идентификатор уведомления') })

export const listMine: RequestHandler = async (req, res) => {
  res.json(await service.listMine(req.user!))
}

/** 204: отвечать нечем — клиент сам знает, что отметил. */
export const markRead: RequestHandler = async (req, res) => {
  const { id } = idParamSchema.parse(req.params)
  await service.markRead(id, req.user!)
  res.status(204).end()
}

export const markAllRead: RequestHandler = async (req, res) => {
  await service.markAllRead(req.user!)
  res.status(204).end()
}

export const devMailbox: RequestHandler = (_req, res) => {
  // Страница только для разработчика: свои правила безопасности, без скриптов.
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'")
  res.type('html').send(renderDevMailbox(service.devMailbox()))
}
