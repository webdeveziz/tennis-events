import { makeAutoObservable, runInAction } from 'mobx'
import type { PaymentMethod, PaymentMethodOption, PaymentQuote } from '@tennis/shared'
import type { Services } from '@/services'
import { ApiRequestError, isAbortError } from '@/services'
import type { RootStore } from './RootStore'
import type { LoadStatus } from './types'

/**
 * Выбор способа оплаты и старт оплаты.
 *
 * Стор открывается на конкретную бронь, просит у сервера расчёт по всем
 * способам и показывает его как есть: сумму, комиссию и итог считает
 * только сервер.
 */
export class PaymentStore {
  bookingId: string | null = null
  quote: PaymentQuote | null = null
  method: PaymentMethod | null = null

  quoteStatus: LoadStatus = 'idle'
  quoteError: ApiRequestError | null = null

  startPending = false
  startError: ApiRequestError | null = null

  private controller: AbortController | null = null

  constructor(
    readonly root: RootStore,
    private readonly service: Services['payments'],
  ) {
    makeAutoObservable<this, 'service' | 'controller'>(this, {
      root: false,
      service: false,
      controller: false,
    })
  }

  get isOpen(): boolean {
    return this.bookingId !== null
  }

  get options(): PaymentMethodOption[] {
    return this.quote?.options ?? []
  }

  get selectedOption(): PaymentMethodOption | null {
    return this.options.find((option) => option.method === this.method) ?? null
  }

  async open(bookingId: string): Promise<void> {
    this.bookingId = bookingId
    this.quote = null
    this.method = null
    this.startError = null

    this.controller?.abort()
    const controller = new AbortController()
    this.controller = controller

    this.quoteStatus = 'loading'
    this.quoteError = null

    try {
      const quote = await this.service.quote(bookingId, controller.signal)
      runInAction(() => {
        this.quote = quote
        // По умолчанию — первый доступный способ: пользователь не должен
        // видеть кнопку «Оплатить», которая ничего не сделает.
        this.method = quote.options.find((option) => option.available)?.method ?? null
        this.quoteStatus = 'ready'
      })
    } catch (error) {
      if (isAbortError(error)) return
      runInAction(() => {
        this.quoteError = ApiRequestError.from(error)
        this.quoteStatus = 'error'
      })
    }
  }

  select(method: PaymentMethod): void {
    this.method = method
    this.startError = null
  }

  close(): void {
    this.controller?.abort()
    this.controller = null
    this.bookingId = null
    this.quote = null
    this.method = null
    this.quoteStatus = 'idle'
    this.startError = null
  }

  /**
   * Начать оплату. Возвращает адрес страницы провайдера или null при
   * ошибке. Переход по адресу — дело менеджера: стор про навигацию не знает.
   */
  async start(): Promise<string | null> {
    const { bookingId, method } = this
    if (!bookingId || !method) return null

    this.startPending = true
    this.startError = null

    try {
      const payment = await this.service.start({
        bookingId,
        method,
        // Пометка в адресе возврата говорит экрану брони: пользователь пришёл
        // с оплаты, можно подождать подтверждения от сервера.
        returnPath: `/bookings/${bookingId}?from=payment`,
      })

      if (!payment.confirmationUrl) {
        runInAction(() => {
          this.startError = ApiRequestError.unexpected(200)
        })
        return null
      }

      return payment.confirmationUrl
    } catch (error) {
      runInAction(() => {
        this.startError = ApiRequestError.from(error)
      })
      return null
    } finally {
      runInAction(() => {
        this.startPending = false
      })
    }
  }
}
