import type { RootStore } from '@/stores/RootStore'
import type { Navigator } from './types'

/**
 * Сценарий «записаться и оплатить».
 *
 * Он задевает сразу несколько систем, поэтому не принадлежит ни одному
 * стору: проверить, вошёл ли пользователь (auth), создать бронь
 * (bookings), обновить карточку события — там поменялись места (eventDetails),
 * открыть выбор способа оплаты (payment) и увести пользователя на страницу
 * провайдера (навигация).
 */
export class BookingFlowManager {
  constructor(
    private readonly root: RootStore,
    private readonly navigator: Navigator,
  ) {}

  /**
   * «Записаться» на карточке события.
   *
   * Гостя отправляем на вход с адресом возврата — после входа он окажется
   * на той же карточке и нажмёт кнопку ещё раз. Записывать автоматически
   * после входа не будем: человек мог передумать, пока вспоминал пароль.
   */
  async join(eventId: string): Promise<void> {
    const { auth, bookings, eventDetails, payment } = this.root

    if (!auth.isAuthenticated) {
      this.navigator.go('/login', { from: `/events/${eventId}` })
      return
    }

    const booking = await bookings.create(eventId)
    if (!booking) return

    await eventDetails.reload()

    // Место получено, но не оплачено — сразу предлагаем оплатить.
    // Лист ожидания и бесплатное событие оплаты не требуют.
    if (booking.status === 'pending') void payment.open(booking.id)
  }

  /** «Оплатить» на карточке события или на экране брони. */
  openPayment(bookingId: string): void {
    void this.root.payment.open(bookingId)
  }

  /** «Перейти к оплате» в окне выбора способа. */
  async pay(): Promise<void> {
    const url = await this.root.payment.start()
    if (url) this.navigator.leave(url)
  }
}
