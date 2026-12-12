/** Наружу из модуля торчат только маршруты — остальное его внутреннее дело. */
export { bookingRoutes } from './bookings.routes.js'

/**
 * Исключения для домена событий: отменить брони вместе с событием и закрыть
 * неподтверждённые брони, когда событие прошло.
 */
export {
  cancelAllForEvent,
  closeUnconfirmedBookings,
  confirmPendingBookingsOfFreeEvent,
} from './bookings.service.js'

/** Фоновые задачи по срокам оплаты — запускаются по таймеру из server.ts. */
export {
  confirmPendingForOnsitePayment,
  expireOverdueBookings,
  remindUpcomingDeadlines,
} from './bookings.service.js'
