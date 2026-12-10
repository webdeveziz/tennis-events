import { env } from '../../config/env.js'
import { MockPaymentProvider } from './MockPaymentProvider.js'
import type { PaymentProvider } from './PaymentProvider.js'
import { YooKassaProvider } from './YooKassaProvider.js'

/**
 * Выбор провайдера по PAYMENT_PROVIDER. Один экземпляр на процесс.
 *
 * Ключи ЮKassa здесь гарантированно есть: при PAYMENT_PROVIDER=yookassa без
 * них config/env.ts не даст серверу стартовать.
 */
const createProvider = (): PaymentProvider => {
  if (env.PAYMENT_PROVIDER === 'yookassa') {
    return new YooKassaProvider(env.YOOKASSA_SHOP_ID!, env.YOOKASSA_SECRET_KEY!)
  }

  return new MockPaymentProvider(`http://127.0.0.1:${env.PORT}`)
}

export const paymentProvider: PaymentProvider = createProvider()

export { MockPaymentProvider } from './MockPaymentProvider.js'
export type { MockCheckoutOutcome } from './MockPaymentProvider.js'
export type { PaymentProvider, RemotePayment } from './PaymentProvider.js'
export { kopecksToAmount } from './amount.js'
