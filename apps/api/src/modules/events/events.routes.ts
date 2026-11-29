import { Router } from 'express'
import { optionalAuth, requireAuth, requireRole } from '../../middleware/auth.js'
import * as controller from './events.controller.js'

/**
 * Маршруты домена событий.
 *
 * Обрати внимание на порядок: `/mine` объявлен ДО `/:id`. Express
 * перебирает маршруты сверху вниз и берёт первый подошедший — будь
 * `/:id` выше, он бы поймал слово «mine» как идентификатор события.
 */

export const eventRoutes = Router()

/** Каталог открыт всем. */
eventRoutes.get('/', controller.list)

/** Свои события, включая черновики. Только для организатора. */
eventRoutes.get('/mine', requireAuth, requireRole('organizer', 'admin'), controller.listOwn)

/**
 * Карточка события. `optionalAuth` — не требует входа, но если токен
 * прислали, подставит пользователя: по нему в ответе заполнится
 * «вы уже записаны».
 */
eventRoutes.get('/:id', optionalAuth, controller.getById)

/** Создавать и править события может организатор или администратор. */
eventRoutes.post('/', requireAuth, requireRole('organizer', 'admin'), controller.create)
eventRoutes.patch('/:id', requireAuth, requireRole('organizer', 'admin'), controller.update)
eventRoutes.post('/:id/cancel', requireAuth, requireRole('organizer', 'admin'), controller.cancel)
