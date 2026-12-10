import type { Services } from '@/services'
import { AuthStore } from './AuthStore'
import { EventsStore } from './EventsStore'

/**
 * Корень всех сторов.
 *
 * Сервисы приходят снаружи, а не импортируются напрямую: в тесте сюда
 * передаются подставные, и стор проверяется без сервера.
 *
 * Сторы видят друг друга через `root` — например, брони смогут спросить
 * у `root.auth`, кто сейчас вошёл.
 */
export class RootStore {
  readonly auth: AuthStore
  readonly events: EventsStore

  constructor(services: Services) {
    this.auth = new AuthStore(this, services.auth)
    this.events = new EventsStore(this, services.events)

    /**
     * Подписка, а не запрос: конструктор по-прежнему ничего не грузит.
     * Если refresh-кука истекла посреди работы, пользователь становится
     * гостем сразу, а не после очередной непонятной ошибки.
     */
    services.session.onExpired(() => this.auth.handleSessionExpired())
  }
}
