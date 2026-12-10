import { makeAutoObservable, runInAction } from 'mobx'
import type { BookingDto, PaymentStatus } from '@tennis/shared'
import { RELEASED_STATUSES } from '@tennis/shared'
import { PAYMENT_POLL_ATTEMPTS, PAYMENT_POLL_INTERVAL_MS } from '@/config/constants'
import type { Services } from '@/services'
import { ApiRequestError, isAbortError } from '@/services'
import type { RootStore } from './RootStore'
import type { LoadStatus } from './types'

/** Платёж ещё может закончиться списанием. */
const IN_FLIGHT: readonly PaymentStatus[] = ['pending', 'processing']

/**
 * Одна бронь — экран, на который провайдер возвращает пользователя после
 * оплаты.
 *
 * Главная тонкость — ожидание подтверждения. Пользователь возвращается со
 * страницы оплаты, а вебхук провайдера может прийти на секунду позже него.
 * Поэтому, если платёж ещё в пути, стор перечитывает бронь раз в пару
 * секунд, пока статус не поменяется. Сам он ничего не подтверждает: он
 * только ждёт, когда это сделает сервер.
 */
export class BookingDetailsStore {
  booking: BookingDto | null = null
  status: LoadStatus = 'idle'
  error: ApiRequestError | null = null

  cancelPending = false
  cancelError: ApiRequestError | null = null

  /** Идёт ожидание подтверждения оплаты. */
  polling = false
  /** Подождали положенное, а подтверждения так и нет. */
  pollingExhausted = false

  private controller: AbortController | null = null
  private pollTimer: ReturnType<typeof setTimeout> | null = null
  private pollAttempts = 0

  constructor(
    readonly root: RootStore,
    private readonly service: Services['bookings'],
  ) {
    makeAutoObservable<this, 'service' | 'controller' | 'pollTimer' | 'pollAttempts'>(this, {
      root: false,
      service: false,
      controller: false,
      pollTimer: false,
      pollAttempts: false,
    })
  }

  /** Бронь ждёт оплаты, и попытка оплаты уже начата — подтверждение в пути. */
  get awaitingPayment(): boolean {
    const booking = this.booking
    return (
      booking?.status === 'pending' &&
      booking.payment !== null &&
      IN_FLIGHT.includes(booking.payment.status)
    )
  }

  get canPay(): boolean {
    return this.booking?.status === 'pending' && this.isUpcoming && !this.isPaymentOverdue
  }

  /**
   * Срок оплаты прошёл. Сервер отменит такую бронь в течение минуты, а пока
   * не даём начать оплату, которую он всё равно отклонит.
   */
  get isPaymentOverdue(): boolean {
    const due = this.booking?.paymentDueAt
    return due !== null && due !== undefined && new Date(due).getTime() <= Date.now()
  }

  get canCancel(): boolean {
    return (
      this.booking !== null && !RELEASED_STATUSES.includes(this.booking.status) && this.isUpcoming
    )
  }

  /** Бронь отменена после оплаты, а возврат ещё не пришёл. */
  get refundInProgress(): boolean {
    return this.booking?.status === 'cancelled' && this.booking.payment?.status === 'succeeded'
  }

  private get isUpcoming(): boolean {
    return this.booking !== null && new Date(this.booking.event.startsAt).getTime() > Date.now()
  }

  /**
   * @param awaitPayment пользователь только что вернулся со страницы оплаты —
   *                     если платёж ещё в пути, ждать подтверждения.
   */
  async load(id: string, awaitPayment = false): Promise<void> {
    this.stopPolling()
    this.pollingExhausted = false
    if (this.booking?.id !== id) this.booking = null

    await this.fetch(id)

    if (awaitPayment && this.awaitingPayment) this.startPolling()
  }

  /** «Проверить ещё раз» после того, как ожидание истекло. */
  async recheck(): Promise<void> {
    if (!this.booking) return
    await this.load(this.booking.id, true)
  }

  async cancelBooking(): Promise<void> {
    if (!this.booking) return
    const id = this.booking.id

    this.cancelPending = true
    this.cancelError = null

    try {
      const booking = await this.service.cancel(id, {})
      runInAction(() => {
        this.booking = booking
      })
    } catch (error) {
      runInAction(() => {
        this.cancelError = ApiRequestError.from(error)
      })
    } finally {
      runInAction(() => {
        this.cancelPending = false
      })
    }
  }

  /** Уход с экрана: остановить и запрос, и ожидание. */
  cancel(): void {
    this.stopPolling()
    this.controller?.abort()
    this.controller = null
  }

  private startPolling(): void {
    this.polling = true
    this.pollAttempts = 0
    this.scheduleNextPoll()
  }

  private scheduleNextPoll(): void {
    this.pollTimer = setTimeout(() => void this.poll(), PAYMENT_POLL_INTERVAL_MS)
  }

  private async poll(): Promise<void> {
    if (!this.booking) return
    this.pollAttempts += 1

    await this.fetch(this.booking.id)

    runInAction(() => {
      if (!this.polling) return

      if (!this.awaitingPayment) {
        this.polling = false
        return
      }

      if (this.pollAttempts >= PAYMENT_POLL_ATTEMPTS) {
        this.polling = false
        this.pollingExhausted = true
        return
      }

      this.scheduleNextPoll()
    })
  }

  private stopPolling(): void {
    if (this.pollTimer) clearTimeout(this.pollTimer)
    this.pollTimer = null
    this.polling = false
  }

  private async fetch(id: string): Promise<void> {
    this.controller?.abort()
    const controller = new AbortController()
    this.controller = controller

    // Повторные чтения во время ожидания не должны мигать крутилкой.
    if (!this.booking) this.status = 'loading'
    this.error = null

    try {
      const booking = await this.service.getById(id, controller.signal)
      runInAction(() => {
        this.booking = booking
        this.status = 'ready'
      })
    } catch (error) {
      if (isAbortError(error)) return
      runInAction(() => {
        this.error = ApiRequestError.from(error)
        this.status = 'error'
        this.polling = false
      })
    }
  }
}
