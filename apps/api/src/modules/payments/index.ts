/** Наружу из модуля торчат маршруты... */
export { paymentRoutes } from './payments.routes.js'

/** ...и возврат: домен броней возвращает деньги при отмене брони или события. */
export { refundBooking } from './payments.service.js'
