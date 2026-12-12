import { reaction } from 'mobx'
import type { Services } from '@/services'
import { AuthStore } from './AuthStore'
import { BookingDetailsStore } from './BookingDetailsStore'
import { BookingsStore } from './BookingsStore'
import { EventDetailsStore } from './EventDetailsStore'
import { EventEditorStore } from './EventEditorStore'
import { EventParticipantsStore } from './EventParticipantsStore'
import { EventsStore } from './EventsStore'
import { NotificationsStore } from './NotificationsStore'
import { OrganizerEventsStore } from './OrganizerEventsStore'
import { PaymentStore } from './PaymentStore'

/**
 * Корень всех сторов.
 *
 * Сервисы приходят снаружи, а не импортируются напрямую: в тесте сюда
 * передаются подставные, и стор проверяется без сервера.
 *
 * Сторы видят друг друга через `root` — например, брони могут спросить
 * у `root.auth`, кто сейчас вошёл.
 */
export class RootStore {
  readonly auth: AuthStore
  readonly events: EventsStore
  readonly eventDetails: EventDetailsStore
  readonly bookings: BookingsStore
  readonly bookingDetails: BookingDetailsStore
  readonly payment: PaymentStore
  readonly notifications: NotificationsStore
  /** Кабинет организатора: свои события, правка события, записавшиеся. */
  readonly organizerEvents: OrganizerEventsStore
  readonly eventEditor: EventEditorStore
  readonly eventParticipants: EventParticipantsStore

  constructor(services: Services) {
    this.auth = new AuthStore(this, services.auth)
    this.events = new EventsStore(this, services.events)
    this.eventDetails = new EventDetailsStore(this, services.events)
    this.bookings = new BookingsStore(this, services.bookings)
    this.bookingDetails = new BookingDetailsStore(this, services.bookings)
    this.payment = new PaymentStore(this, services.payments)
    this.notifications = new NotificationsStore(this, services.notifications)
    this.organizerEvents = new OrganizerEventsStore(this, services.events)
    this.eventEditor = new EventEditorStore(this, services.events)
    this.eventParticipants = new EventParticipantsStore(this, services.bookings)

    /**
     * Подписка, а не запрос: конструктор по-прежнему ничего не грузит.
     * Если refresh-кука истекла посреди работы, пользователь становится
     * гостем сразу, а не после очередной непонятной ошибки.
     */
    services.session.onExpired(() => this.auth.handleSessionExpired())

    /**
     * Колокольчик опрашивает сервер, только пока пользователь вошёл. Это
     * реакция на появление зависимости, а не запрос в конструкторе: при
     * создании пользователь ещё неизвестен, и первая загрузка начнётся,
     * когда сессия восстановится или пользователь войдёт.
     */
    reaction(
      () => this.auth.isAuthenticated,
      (signedIn) => (signedIn ? this.notifications.start() : this.notifications.stop()),
    )
  }
}
