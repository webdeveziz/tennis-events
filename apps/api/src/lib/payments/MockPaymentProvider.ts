import { randomUUID } from 'node:crypto'
import type { PaymentMethod } from '@tennis/shared'
import { NotFoundError } from '../../errors/AppError.js'
import { logger } from '../logger.js'
import type {
  CreatePaymentParams,
  CreateRefundParams,
  CreatedPayment,
  PaymentProvider,
  RemotePayment,
} from './PaymentProvider.js'

/**
 * Заглушка платёжного провайдера — ТОЛЬКО для разработки.
 *
 * Ведёт себя как настоящий провайдер, но денег не трогает:
 *
 *  - «платёжная страница» — простая HTML-страница самого API с двумя
 *    кнопками: «оплатить» и «отказаться» (маршрут mock-checkout в модуле
 *    платежей);
 *  - после нажатия заглушка, как настоящий провайдер, шлёт HTTP-вебхук на
 *    наш же `/api/payments/webhook`. Статус платежа меняет обработчик
 *    вебхука, а не кнопка, — то есть проверяется тот же путь, что и в бою.
 *
 * Состояние живёт в памяти процесса: после перезапуска сервера заглушка
 * забывает свои платежи. Для разработки этого достаточно; в продакшене
 * заглушку не даст включить проверка в config/env.ts.
 */

interface MockPayment {
  id: string
  status: RemotePayment['status']
  amountKopecks: number
  description: string
  returnUrl: string
}

export type MockCheckoutOutcome = 'succeeded' | 'failed'

export class MockPaymentProvider implements PaymentProvider {
  readonly name = 'mock'
  readonly supportedMethods: readonly PaymentMethod[] = ['card', 'sbp', 'yoomoney']

  private readonly payments = new Map<string, MockPayment>()
  /** Ключ идемпотентности → платёж. Повтор с тем же ключом вернёт тот же платёж. */
  private readonly byIdempotencyKey = new Map<string, string>()

  /**
   * @param apiBaseUrl адрес самого API: на него ведёт «платёжная страница»
   *                   и на него же заглушка шлёт вебхуки.
   */
  constructor(private readonly apiBaseUrl: string) {}

  async createPayment(params: CreatePaymentParams): Promise<CreatedPayment> {
    const known = this.byIdempotencyKey.get(params.idempotencyKey)
    const payment = known ? this.payments.get(known) : undefined

    if (payment) return this.toCreated(payment)

    const created: MockPayment = {
      id: `mock_${randomUUID()}`,
      status: 'pending',
      amountKopecks: params.amountKopecks,
      description: params.description,
      returnUrl: params.returnUrl,
    }

    this.payments.set(created.id, created)
    this.byIdempotencyKey.set(params.idempotencyKey, created.id)

    return this.toCreated(created)
  }

  async getPayment(providerPaymentId: string): Promise<RemotePayment> {
    const payment = this.require(providerPaymentId)
    return { status: payment.status, amountKopecks: payment.amountKopecks }
  }

  async createRefund(params: CreateRefundParams): Promise<void> {
    const payment = this.require(params.providerPaymentId)
    if (payment.status !== 'succeeded') return

    payment.status = 'refunded'
    this.sendWebhook(payment.id)
  }

  parseNotification(body: unknown): string | null {
    if (typeof body !== 'object' || body === null) return null
    const { paymentId } = body as { paymentId?: unknown }
    return typeof paymentId === 'string' ? paymentId : null
  }

  /** Что показать на «платёжной странице». */
  getCheckout(providerPaymentId: string): Readonly<MockPayment> {
    return this.require(providerPaymentId)
  }

  /**
   * Пользователь нажал кнопку на «платёжной странице».
   * Возвращает адрес, куда отправить его дальше.
   */
  completeCheckout(providerPaymentId: string, outcome: MockCheckoutOutcome): string {
    const payment = this.require(providerPaymentId)

    // Повторное нажатие (кнопка «назад» в браузере) ничего не меняет.
    if (payment.status === 'pending') {
      payment.status = outcome
      this.sendWebhook(payment.id)
    }

    return payment.returnUrl
  }

  private require(providerPaymentId: string): MockPayment {
    const payment = this.payments.get(providerPaymentId)
    if (!payment) {
      throw new NotFoundError('Заглушка не знает такого платежа — возможно, сервер перезапускался')
    }
    return payment
  }

  private toCreated(payment: MockPayment): CreatedPayment {
    return {
      providerPaymentId: payment.id,
      confirmationUrl: `${this.apiBaseUrl}/api/payments/mock-checkout/${payment.id}`,
    }
  }

  /**
   * Вебхук уходит асинхронно и по HTTP — как у настоящего провайдера.
   * Поэтому пользователь может вернуться в приложение раньше, чем статус
   * обновится, и интерфейс обязан это пережить. Хорошо, что заглушка
   * воспроизводит и это.
   */
  private sendWebhook(providerPaymentId: string): void {
    void fetch(`${this.apiBaseUrl}/api/payments/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paymentId: providerPaymentId }),
    })
      .then((response) => {
        if (!response.ok) {
          logger.warn({ providerPaymentId, status: response.status }, 'Заглушка: вебхук не принят')
        }
      })
      .catch((error: unknown) => {
        logger.error({ err: error, providerPaymentId }, 'Заглушка: вебхук не отправлен')
      })
  }
}
