import type { BookingStatus, PaymentStatus } from '@tennis/shared'

/**
 * Что делать, когда провайдер сообщил новое состояние платежа.
 *
 * Здесь только решение, без базы и сети: на вход — что у нас записано и что
 * сказал провайдер, на выход — что поменять. Поэтому все хитрые случаи
 * проверяются обычными тестами, без поднятой базы (см. __tests__).
 *
 * Хитрых случаев четыре, и каждый случается в жизни.
 *
 * 1. Вебхуки приходят не по порядку и по нескольку раз. Провайдер повторяет
 *    уведомление, пока не получит от нас 200, а сеть может доставить
 *    старое позже нового. Поэтому статус платежа двигается только вперёд:
 *    `succeeded` не откатится в `pending` из-за опоздавшего уведомления.
 *
 * 2. Деньги пришли, а место уже не нужно. Игрок открыл оплату, отменил
 *    бронь и всё равно заплатил на открытой вкладке. Или открыл две вкладки
 *    оплаты разными способами и оплатил обе. Деньги списаны — их нужно
 *    вернуть, а не молча оставить себе.
 *
 * 3. Сумма не та. Провайдер списал не столько, сколько мы просили. Так не
 *    должно быть никогда, но если случилось — место не подтверждаем,
 *    деньги возвращаем и громко пишем в лог.
 *
 * 4. Возврат. Бронь переходит в `refunded`, только если на ней не осталось
 *    других успешных платежей: возврат лишнего второго платежа не должен
 *    отнимать место, оплаченное первым.
 */

/**
 * Порядок статусов. `failed` и `succeeded` — оба конечные для попытки
 * оплаты, поэтому стоят на одной ступени; дальше `succeeded` может уйти
 * только в `refunded`.
 */
const RANK: Record<PaymentStatus, number> = {
  pending: 0,
  processing: 1,
  succeeded: 2,
  failed: 2,
  refunded: 3,
}

export interface WebhookPlanInput {
  payment: { status: PaymentStatus; totalKopecks: number }
  booking: { status: BookingStatus }
  /** Что сообщил провайдер. */
  remote: { status: PaymentStatus; amountKopecks: number }
  /** Есть ли у брони ДРУГОЙ успешный платёж, кроме этого. */
  hasOtherSucceededPayment: boolean
}

export type WebhookWarning =
  /** Сумма у провайдера не совпала с нашей. */
  | 'amount_mismatch'
  /** Деньги пришли за бронь, которую уже нельзя оплатить. */
  | 'booking_not_payable'
  /** Провайдер сообщил переход, которого быть не может (например, failed → succeeded). */
  | 'impossible_transition'

export interface WebhookPlan {
  /** Новый статус платежа; `null` — не менять. */
  paymentStatus: PaymentStatus | null
  /** Новый статус брони; `null` — не менять. */
  bookingStatus: BookingStatus | null
  /** Бронь держала место и больше не держит — место надо отдать очереди. */
  releasesSeat: boolean
  /** Вернуть деньги, и сколько. `null` — не возвращать. */
  refundKopecks: number | null
  warning: WebhookWarning | null
}

const NOTHING: WebhookPlan = {
  paymentStatus: null,
  bookingStatus: null,
  releasesSeat: false,
  refundKopecks: null,
  warning: null,
}

export const planWebhook = (input: WebhookPlanInput): WebhookPlan => {
  const { payment, booking, remote } = input

  // Повтор уже обработанного уведомления — самый частый случай.
  if (remote.status === payment.status) return NOTHING

  // Опоздавшее старое уведомление.
  if (RANK[remote.status] < RANK[payment.status]) return NOTHING

  // failed ↔ succeeded: одна ступень, разные исходы. Не верим и не трогаем.
  if (RANK[remote.status] === RANK[payment.status]) {
    return { ...NOTHING, warning: 'impossible_transition' }
  }

  switch (remote.status) {
    case 'pending':
    case 'processing':
    case 'failed':
      // Бронь не трогаем: после неудачной попытки игрок может заплатить снова.
      return { ...NOTHING, paymentStatus: remote.status }

    case 'succeeded': {
      const succeeded = { ...NOTHING, paymentStatus: 'succeeded' as const }

      if (remote.amountKopecks !== payment.totalKopecks) {
        // Возвращаем то, что реально списано, а не то, что мы просили.
        return { ...succeeded, refundKopecks: remote.amountKopecks, warning: 'amount_mismatch' }
      }

      if (booking.status !== 'pending') {
        return { ...succeeded, refundKopecks: remote.amountKopecks, warning: 'booking_not_payable' }
      }

      return { ...succeeded, bookingStatus: 'paid' }
    }

    case 'refunded': {
      const refunded = { ...NOTHING, paymentStatus: 'refunded' as const }

      if (input.hasOtherSucceededPayment) return refunded

      if (booking.status === 'paid') {
        // Возврат сделали в кабинете провайдера, минуя отмену брони.
        return { ...refunded, bookingStatus: 'refunded', releasesSeat: true }
      }

      if (booking.status === 'cancelled') {
        // Обычный путь: бронь отменили, деньги вернулись.
        return { ...refunded, bookingStatus: 'refunded' }
      }

      return refunded
    }
  }
}
