/** Наружу из модуля торчат только маршруты — остальное его внутреннее дело. */
export { eventRoutes } from './events.routes.js'

/** Перевод прошедших событий в completed — запускается по таймеру из server.ts. */
export { completeFinishedEvents } from './events.service.js'
