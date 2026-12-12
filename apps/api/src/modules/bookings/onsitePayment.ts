import type { BookingStatus } from '@tennis/shared'

/**
 * Можно ли организатору отметить «игрок заплатил на месте» — чистая функция.
 *
 * Отметка — это учёт денег, которые сайт сам не видит: их принимает
 * администратор площадки. Поэтому она имеет смысл только у брони, за которую
 * действительно ждут наличные или перевод на месте:
 *
 *  - место закреплено (`paid`). У `pending` место держится лишь до срока
 *    оплаты, у `waitlisted` его нет, у отменённой — уже нет;
 *  - участие платное. За бесплатное событие брать нечего;
 *  - бронь не оплачена на сайте. Онлайн-оплату подтверждает вебхук
 *    провайдера, и вторая, «ручная» отметка о тех же деньгах только
 *    запутала бы организатора.
 *
 * Функция вынесена из сервиса, чтобы правило проверялось тестом без базы.
 * Возвращает причину отказа или null, если отметить можно.
 */

export type OnsiteMarkBlocker = 'not_paid' | 'free' | 'paid_online'

export interface OnsiteMarkInput {
  status: BookingStatus
  /** Цена участия по этой брони, копейки (см. bookingPrice.ts). */
  priceKopecks: number
  paidOnline: boolean
}

export const onsiteMarkBlocker = (booking: OnsiteMarkInput): OnsiteMarkBlocker | null => {
  if (booking.status !== 'paid') return 'not_paid'
  if (booking.paidOnline) return 'paid_online'
  if (booking.priceKopecks === 0) return 'free'
  return null
}

/** Тексты отказа для ответа API — по одному на причину. */
export const ONSITE_MARK_MESSAGES: Record<OnsiteMarkBlocker, string> = {
  not_paid: 'Отметить оплату можно только у брони с закреплённым местом',
  free: 'Участие бесплатное — отмечать нечего',
  paid_online: 'Бронь уже оплачена на сайте',
}
