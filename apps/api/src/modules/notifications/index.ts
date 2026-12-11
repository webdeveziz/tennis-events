/** Наружу из модуля — маршруты... */
export { notificationRoutes } from './notifications.routes.js'

/**
 * ...и запись уведомлений: её зовут другие домены в своих транзакциях,
 * когда происходит то, о чём игрока нужно известить.
 */
export { aboutBooking, notify } from './notifications.service.js'
export type { NotificationInput } from './notifications.service.js'

/** Отправка писем — запускается по таймеру из server.ts. */
export { sendPendingEmails } from './notifications.service.js'
