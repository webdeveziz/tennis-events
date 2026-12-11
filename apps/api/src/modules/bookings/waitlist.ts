import type { BookingStatus } from '@tennis/shared'
import { logger } from '../../lib/logger.js'
import * as repo from './bookings.repository.js'
import { bookingBasePrice } from './bookingPrice.js'
import { paymentDueAtFor } from './paymentDeadline.js'
import type { Tx } from './bookings.repository.js'
import { aboutBooking, notify } from '../notifications/index.js'

/**
 * Место и очередь ожидания — правила, которые нужны двум доменам.
 *
 * Место освобождается не только при отмене брони (домен броней), но и при
 * возврате денег, сделанном в кабинете провайдера (домен платежей). Правило
 * «освободилось место — отдай первому в очереди» должно быть одно, поэтому
 * оно вынесено сюда, а не продублировано.
 *
 * Отдельный файл, а не bookings.service.ts, — ради направления зависимостей:
 * сервис броней зовёт платежи (вернуть деньги при отмене), и если бы платежи
 * в ответ импортировали сервис броней, модули импортировали бы друг друга
 * по кругу. Этот файл зависит только от репозитория.
 */

/**
 * С каким статусом бронь получает место.
 *
 * За бесплатное событие платить нечего, поэтому место закрепляется сразу —
 * статусом `paid` («место закреплено»). Иначе бронь висела бы в `pending`
 * в ожидании оплаты, которой никогда не будет.
 */
export const seatStatusFor = (event: { priceKopecks: number }): BookingStatus =>
  event.priceKopecks === 0 ? 'paid' : 'pending'

/**
 * Поля брони, получившей место: статус и, если нужно платить, срок оплаты.
 * Одна функция для записи и для перехода из очереди — чтобы срок не
 * забыли проставить ни в одном из путей.
 */
export const seatFieldsFor = (
  event: { priceKopecks: number; startsAt: Date },
  now = new Date(),
): { status: BookingStatus; paymentDueAt: Date | null } => {
  const status = seatStatusFor(event)
  return {
    status,
    paymentDueAt: status === 'pending' ? paymentDueAtFor(now, event.startsAt) : null,
  }
}

/**
 * Отдать освободившееся место первому в очереди. Вызывается внутри
 * транзакции, которая уже держит блокировку события, — иначе место могли бы
 * одновременно получить двое.
 *
 * Возвращает идентификатор брони, получившей место, или null, если очередь пуста.
 */
export const promoteFromWaitlist = async (
  tx: Tx,
  event: { id: string; title: string; priceKopecks: number; startsAt: Date },
): Promise<string | null> => {
  const next = await repo.findFirstWaitlisted(tx, event.id)
  if (!next) return null

  /**
   * Платит ли игрок, решает ЕГО цена — зафиксированная при записи в очередь,
   * с учётом скидки (bookingPrice.ts), а не текущая цена события.
   */
  const seat = seatFieldsFor({
    priceKopecks: bookingBasePrice(next.priceKopecks, event.priceKopecks),
    startsAt: event.startsAt,
  })
  await repo.updateBooking(tx, next.id, seat)
  logger.info(
    { bookingId: next.id, eventId: event.id },
    'Место освободилось и передано первому в очереди',
  )

  /**
   * Игрок должен узнать об этом сразу: на оплату у него 30 минут, а сам он
   * на сайт может и не зайти. Уведомление пишется в этой же транзакции —
   * письмо по нему уйдёт фоновой задачей через несколько секунд.
   */
  await notify(tx, {
    userId: next.userId,
    type: 'seat_offered',
    data: aboutBooking(next, event, {
      ...(seat.paymentDueAt ? { paymentDueAt: seat.paymentDueAt.toISOString() } : {}),
      confirmed: seat.status === 'paid',
    }),
  })

  return next.id
}
