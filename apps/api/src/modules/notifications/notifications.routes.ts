import { Router } from 'express'
import { env } from '../../config/env.js'
import { requireAuth } from '../../middleware/auth.js'
import * as controller from './notifications.controller.js'

/**
 * Маршруты уведомлений. Все — только для вошедшего пользователя и только
 * про его уведомления: идентификатор берётся из токена, а не из запроса.
 *
 * Исключение — dev-ящик писем: он есть только при MAIL_PROVIDER=mock (в
 * продакшене заглушка запрещена), и с настоящей почтой маршрута нет вовсе.
 * Объявлен до `requireAuth`: это инструмент разработчика, а письма в нём —
 * всех пользователей сразу.
 */

export const notificationRoutes = Router()

if (env.MAIL_PROVIDER === 'mock') {
  notificationRoutes.get('/dev-mailbox', controller.devMailbox)
}

notificationRoutes.use(requireAuth)

/** Последние уведомления и число непрочитанных — для колокольчика. */
notificationRoutes.get('/', controller.listMine)
notificationRoutes.post('/read-all', controller.markAllRead)
notificationRoutes.post('/:id/read', controller.markRead)
