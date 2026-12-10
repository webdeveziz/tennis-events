import { AuthService } from './auth/AuthService'
import { ApiSession } from './core/ApiSession'
import { EventsService } from './events/EventsService'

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
  }
}

export type Services = ReturnType<typeof createServices>

export { ApiRequestError } from './core/ApiRequestError'
export { isAbortError } from './core/ServiceCore'
export type { EventListQuery } from './events/dto/EventListQuery'
