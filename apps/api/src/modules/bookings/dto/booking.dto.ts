import type { Booking, Event, Payment, User } from '@prisma/client'
import type { BookingDto, EventBookingDto } from '@tennis/shared'
import { toPublicUser } from '../../auth/dto/auth.dto.js'
import { toEventListItem } from '../../events/dto/event.dto.js'
import { toPaymentDto } from '../../payments/dto/payment.dto.js'
import { bookingBasePrice } from '../bookingPrice.js'

/**
 * Отображение брони из базы в ответ API.
 *
 * Здесь же объявлены формы строк, которые возвращает репозиторий. Держать
 * их рядом с преобразованием удобно: видно, что из базы пришло и что из
 * этого ушло наружу.
 */

/** Голая строка события и голая строка брони — без связей. */
export type EventRow = Event
export type BookingRow = Booking

/** Бронь вместе с событием: то, что видит игрок в своём списке. */
export type BookingWithEvent = Booking & {
  event: Event & { organizer: User; _count: { bookings: number } }
  payments: Payment[]
}

/**
 * Бронь вместе с игроком: то, что видит организатор в списке записавшихся.
 * Из платежей нужны только успешные и только сам факт: «оплачено на сайте».
 */
export type BookingWithUser = Booking & { user: User; payments: Array<{ id: string }> }

/**
 * Номера в очереди ожидания: идентификатор брони → позиция, начиная с 1.
 *
 * На вход идут брони одного или нескольких событий, уже отсортированные
 * по времени записи. Очередь считается отдельно для каждого события,
 * поэтому счётчик свой на событие.
 */
export const buildWaitlistPositions = (
  ordered: Array<{ id: string; eventId: string }>,
): Map<string, number> => {
  const positions = new Map<string, number>()
  const seen = new Map<string, number>()

  for (const booking of ordered) {
    const next = (seen.get(booking.eventId) ?? 0) + 1
    seen.set(booking.eventId, next)
    positions.set(booking.id, next)
  }

  return positions
}

/**
 * `waitlistPosition` приходит снаружи, а не считается здесь: позиция
 * зависит от других броней того же события, а функция видит только одну.
 */
export const toBookingDto = (
  booking: BookingWithEvent,
  waitlistPosition: number | null,
): BookingDto => ({
  id: booking.id,
  status: booking.status,
  event: toEventListItem(booking.event),
  createdAt: booking.createdAt.toISOString(),
  notes: booking.notes,
  waitlistPosition: booking.status === 'waitlisted' ? waitlistPosition : null,
  // Срок от прошлого ожидания оплаты может остаться в строке — наружу только у pending.
  paymentDueAt: booking.status === 'pending' ? (booking.paymentDueAt?.toISOString() ?? null) : null,
  priceKopecks: bookingBasePrice(booking.priceKopecks, booking.event.priceKopecks),
  cancelledAt: booking.cancelledAt?.toISOString() ?? null,
  cancelledReason: booking.cancelledReason,
  payment: booking.payments[0] ? toPaymentDto(booking.payments[0]) : null,
})

/**
 * @param eventPriceKopecks  текущая цена события: цену брони считаем по ней
 *   и по цене на момент записи (bookingPrice.ts). Событие у всех строк
 *   списка одно, поэтому цена передаётся числом, а не тянется с каждой бронью.
 */
export const toEventBookingDto = (
  booking: BookingWithUser,
  waitlistPosition: number | null,
  eventPriceKopecks: number,
): EventBookingDto => ({
  id: booking.id,
  status: booking.status,
  user: toPublicUser(booking.user),
  /** Эта форма отдаётся только организатору события и администратору. */
  contactPhone: booking.user.phone,
  notes: booking.notes,
  waitlistPosition: booking.status === 'waitlisted' ? waitlistPosition : null,
  priceKopecks: bookingBasePrice(booking.priceKopecks, eventPriceKopecks),
  paidOnline: booking.payments.length > 0,
  onsitePaidAt: booking.onsitePaidAt?.toISOString() ?? null,
  createdAt: booking.createdAt.toISOString(),
})
