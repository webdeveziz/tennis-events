import type { PaymentDto, PaymentQuote, StartPaymentInput } from '@tennis/shared'
import { ServiceCore } from '../core/ServiceCore'

/**
 * Оплата брони.
 *
 * Суммы клиент не присылает никогда: и расчёт, и итог считает сервер.
 * Статус платежа отсюда тоже не подтвердить — его меняет только вебхук
 * провайдера, а клиент лишь перечитывает бронь, чтобы обновить экран.
 */
export class PaymentsService extends ServiceCore {
  quote(bookingId: string, signal?: AbortSignal): Promise<PaymentQuote> {
    return this.get<PaymentQuote>('/payments/quote', { bookingId }, signal)
  }

  /** Ответ содержит `confirmationUrl` — страницу оплаты провайдера. */
  start(input: StartPaymentInput): Promise<PaymentDto> {
    return this.post<PaymentDto>('/payments', input)
  }
}
