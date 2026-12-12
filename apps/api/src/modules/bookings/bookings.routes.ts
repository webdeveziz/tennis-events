import { Router } from 'express'
import { requireAuth } from '../../middleware/auth.js'
import * as controller from './bookings.controller.js'

/**
 * Маршруты домена броней. Публичных среди них нет: бронь — это всегда
 * чья-то бронь, поэтому `requireAuth` стоит на всех.
 *
 * Порядок снова важен: `/mine` и `/event/...` объявлены ДО `/:id`, иначе
 * `/:id` поймал бы слово «mine» как идентификатор брони.
 */

export const bookingRoutes = Router()

bookingRoutes.use(requireAuth)

/** Записаться на событие. */
bookingRoutes.post('/', controller.create)

/** Свои брони. Чужие сюда не попадут: идентификатор берётся из токена. */
bookingRoutes.get('/mine', controller.listMine)

/**
 * Записавшиеся на событие — для организатора. Роль здесь не проверяется
 * middleware: мало быть организатором вообще, надо быть организатором
 * ИМЕННО ЭТОГО события. Такую проверку middleware сделать не может —
 * она требует похода в базу, и живёт в сервисе.
 */
bookingRoutes.get('/event/:eventId', controller.listForEvent)

bookingRoutes.get('/:id', controller.getById)
bookingRoutes.post('/:id/cancel', controller.cancel)

/**
 * Отметка «деньги получены на месте». Роль, как и у списка записавшихся,
 * проверяет сервис: нужен организатор именно этого события.
 */
bookingRoutes.post('/:id/onsite-payment', controller.markOnsitePayment)
