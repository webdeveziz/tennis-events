import { AuthService } from './auth/AuthService'
import { BookingsService } from './bookings/BookingsService'
import { ApiSession } from './core/ApiSession'
import { EventsService } from './events/EventsService'
import { NotificationsService } from './notifications/NotificationsService'
import { PaymentsService } from './payments/PaymentsService'

/**
 * Все сервисы приложения с одной общей сессией.
 *
 * Создаются функцией, а не синглтонами модуля: в тесте стор получает
 * подставные сервисы, и для этого не нужно подменять импорты.
 */
export const createServices = () => {
  const session = new ApiSession()

  return {
    session,
    auth: new AuthService(session),
    events: new EventsService(session),
    bookings: new BookingsService(session),
    payments: new PaymentsService(session),
    notifications: new NotificationsService(session),
  }
}

export type Services = ReturnType<typeof createServices>

export { ApiRequestError } from './core/ApiRequestError'
export { isAbortError } from './core/ServiceCore'
export type { BookingListQuery } from './bookings/dto/BookingListQuery'
export type { EventListQuery } from './events/dto/EventListQuery'
