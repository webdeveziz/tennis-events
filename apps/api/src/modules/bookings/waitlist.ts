import type { BookingStatus } from '@tennis/shared'
import { logger } from '../../lib/logger.js'
import * as repo from './bookings.repository.js'
import type { Tx } from './bookings.repository.js'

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
 * Отдать освободившееся место первому в очереди. Вызывается внутри
 * транзакции, которая уже держит блокировку события, — иначе место могли бы
 * одновременно получить двое.
 *
 * Возвращает идентификатор брони, получившей место, или null, если очередь пуста.
 */
export const promoteFromWaitlist = async (
  tx: Tx,
  event: { id: string; priceKopecks: number },
): Promise<string | null> => {
  const next = await repo.findFirstWaitlisted(tx, event.id)
  if (!next) return null

  await repo.updateBooking(tx, next.id, { status: seatStatusFor(event) })
  logger.info(
    { bookingId: next.id, eventId: event.id },
    'Место освободилось и передано первому в очереди',
  )

  // TODO: письмо игроку о том, что место освободилось (и его нужно
  // оплатить, если событие платное). Появится вместе с модулем уведомлений.

  return next.id
}
