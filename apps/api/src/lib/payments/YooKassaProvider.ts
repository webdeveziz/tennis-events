import { z } from 'zod'
import type { PaymentMethod, PaymentStatus } from '@tennis/shared'
import { UpstreamError } from '../../errors/AppError.js'
import { logger } from '../logger.js'
import { amountToKopecks, kopecksToAmount } from './amount.js'
import type {
  CreatePaymentParams,
  CreateRefundParams,
  CreatedPayment,
  PaymentProvider,
  RemotePayment,
} from './PaymentProvider.js'

/**
 * ЮKassa — боевой провайдер.
 *
 * Общение — обычный HTTP с JSON. Аутентификация — Basic: идентификатор
 * магазина и секретный ключ. Каждый запрос, который что-то создаёт, несёт
 * заголовок `Idempotence-Key` (зачем — см. `CreatePaymentParams`).
 *
 * Документация: https://yookassa.ru/developers/api
 *
 * Про вебхуки: ЮKassa их не подписывает. Поэтому из уведомления берётся
 * только идентификатор платежа, а статус переспрашивается у API, — см.
 * `PaymentProvider`. Это рекомендованный ЮKassa способ проверки.
 */

const API_URL = 'https://api.yookassa.ru/v3'

/** Дольше ждать нет смысла: пользователь в это время смотрит на крутилку. */
const REQUEST_TIMEOUT_MS = 10_000

/** У ЮKassa ограничение на длину описания платежа. */
const DESCRIPTION_MAX_LENGTH = 128

/** Наши способы оплаты → их названия в ЮKassa. */
const METHOD_TYPES: Record<PaymentMethod, string> = {
  card: 'bank_card',
  sbp: 'sbp',
  yoomoney: 'yoo_money',
}

const amountSchema = z.object({ value: z.string(), currency: z.string() })

/** Только те поля ответа, которые нам нужны. Остальное zod молча отбросит. */
const paymentSchema = z.object({
  id: z.string(),
  status: z.enum(['pending', 'waiting_for_capture', 'succeeded', 'canceled']),
  amount: amountSchema,
  refunded_amount: amountSchema.optional(),
  confirmation: z.object({ confirmation_url: z.string().optional() }).optional(),
})

const notificationSchema = z.object({
  type: z.literal('notification'),
  event: z.string(),
  object: z.object({ id: z.string(), payment_id: z.string().optional() }),
})

type YooKassaPayment = z.infer<typeof paymentSchema>

/**
 * Разбор ответа ЮKassa. Через safeParse, а не parse: ошибка zod ушла бы в
 * общий обработчик и превратилась в 400 «проверьте поля» — как будто
 * ошибся пользователь. А ошибся внешний сервис, это 502.
 */
const parsePayment = (raw: unknown): YooKassaPayment => {
  const parsed = paymentSchema.safeParse(raw)
  if (parsed.success) return parsed.data

  logger.error({ issues: parsed.error.issues }, 'Неожиданный формат ответа ЮKassa')
  throw new UpstreamError('Платёжный сервис вернул неожиданный ответ')
}

/**
 * Статус ЮKassa → наш статус.
 *
 * Возврат у ЮKassa — не статус платежа, а отдельный объект. Платёж после
 * полного возврата остаётся `succeeded`, но с заполненным `refunded_amount`.
 * Для нас это уже `refunded`.
 */
const toPaymentStatus = (payment: YooKassaPayment): PaymentStatus => {
  switch (payment.status) {
    case 'pending':
      return 'pending'
    case 'waiting_for_capture':
      return 'processing'
    case 'canceled':
      return 'failed'
    case 'succeeded': {
      const paid = amountToKopecks(payment.amount.value)
      const refunded = payment.refunded_amount ? amountToKopecks(payment.refunded_amount.value) : 0
      return refunded >= paid ? 'refunded' : 'succeeded'
    }
  }
}

export class YooKassaProvider implements PaymentProvider {
  readonly name = 'yookassa'
  readonly supportedMethods: readonly PaymentMethod[] = ['card', 'sbp', 'yoomoney']

  private readonly authorization: string

  constructor(shopId: string, secretKey: string) {
    this.authorization = `Basic ${Buffer.from(`${shopId}:${secretKey}`).toString('base64')}`
  }

  async createPayment(params: CreatePaymentParams): Promise<CreatedPayment> {
    const body = {
      amount: { value: kopecksToAmount(params.amountKopecks), currency: 'RUB' },
      /**
       * `capture: true` — списать сразу. Без него деньги только замораживаются
       * на карте, и списание надо подтверждать отдельным запросом.
       */
      capture: true,
      confirmation: { type: 'redirect', return_url: params.returnUrl },
      payment_method_data: { type: METHOD_TYPES[params.method] },
      description: params.description.slice(0, DESCRIPTION_MAX_LENGTH),
      metadata: params.metadata,
    }

    const payment = parsePayment(
      await this.request('POST', '/payments', body, params.idempotencyKey),
    )

    const confirmationUrl = payment.confirmation?.confirmation_url
    if (!confirmationUrl) {
      throw new UpstreamError('Платёжный сервис не вернул адрес страницы оплаты')
    }

    return { providerPaymentId: payment.id, confirmationUrl }
  }

  async getPayment(providerPaymentId: string): Promise<RemotePayment> {
    const payment = parsePayment(
      await this.request('GET', `/payments/${encodeURIComponent(providerPaymentId)}`),
    )

    return {
      status: toPaymentStatus(payment),
      amountKopecks: amountToKopecks(payment.amount.value),
    }
  }

  async createRefund(params: CreateRefundParams): Promise<void> {
    await this.request(
      'POST',
      '/refunds',
      {
        payment_id: params.providerPaymentId,
        amount: { value: kopecksToAmount(params.amountKopecks), currency: 'RUB' },
      },
      params.idempotencyKey,
    )
  }

  parseNotification(body: unknown): string | null {
    const parsed = notificationSchema.safeParse(body)
    if (!parsed.success) return null

    // У событий возврата (`refund.succeeded`) объект — сам возврат, а
    // платёж, к которому он относится, лежит в `payment_id`.
    return parsed.data.object.payment_id ?? parsed.data.object.id
  }

  private async request(
    method: 'GET' | 'POST',
    path: string,
    body?: unknown,
    idempotencyKey?: string,
  ): Promise<unknown> {
    const headers: Record<string, string> = { Authorization: this.authorization }
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    if (idempotencyKey) headers['Idempotence-Key'] = idempotencyKey

    let response: Response
    try {
      response = await fetch(`${API_URL}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
    } catch (error) {
      logger.error({ err: error, path }, 'ЮKassa не ответила')
      throw new UpstreamError('Платёжный сервис не отвечает, попробуйте позже')
    }

    const payload: unknown = await response.json().catch(() => null)

    if (!response.ok) {
      // Тело ошибки ЮKassa объясняет, что не так, — в лог, но не пользователю.
      logger.error({ status: response.status, payload, path }, 'ЮKassa вернула ошибку')
      throw new UpstreamError('Платёжный сервис отклонил запрос')
    }

    return payload
  }
}
