import type { Booking, Event, Payment } from '@prisma/client'
import type { PaymentDto } from '@tennis/shared'

/**
 * Отображение платежа из базы в ответ API и формы строк репозитория.
 */

export type PaymentRow = Payment

/** Бронь с событием — всё, что нужно, чтобы решить, можно ли её оплатить. */
export type BookingWithEventRow = Booking & { event: Event }

/** Платёж с бронью и событием — для проверок доступа и обработки вебхука. */
export type PaymentWithBooking = Payment & { booking: BookingWithEventRow }

export const toPaymentDto = (payment: PaymentRow): PaymentDto => ({
  id: payment.id,
  status: payment.status,
  method: payment.method,
  /**
   * Разложение суммы берётся из строки платежа, а не считается заново.
   * Тариф провайдера может измениться завтра, а в чеке должна остаться
   * та сумма, которую человек видел при оплате.
   */
  breakdown: {
    base: payment.baseKopecks,
    commission: payment.commissionKopecks,
    total: payment.totalKopecks,
    method: payment.method,
  },
  confirmationUrl: payment.confirmationUrl,
  createdAt: payment.createdAt.toISOString(),
})
