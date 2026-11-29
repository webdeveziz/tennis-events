/** Наружу из модуля торчат только маршруты — остальное его внутреннее дело. */
export { bookingRoutes } from './bookings.routes.js'

/** Исключение: домен событий отменяет брони вместе с событием. */
export { cancelAllForEvent } from './bookings.service.js'
