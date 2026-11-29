import type { Booking, Event, Payment, User } from '@prisma/client'
import type { BookingDto, EventBookingDto, PaymentDto } from '@tennis/shared'
import { toPublicUser } from '../../auth/dto/auth.dto.js'
import { toEventListItem } from '../../events/dto/event.dto.js'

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

/** Бронь вместе с игроком: то, что видит организатор в списке записавшихся. */
export type BookingWithUser = Booking & { user: User }

const toPaymentDto = (payment: Payment): PaymentDto => ({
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
  cancelledAt: booking.cancelledAt?.toISOString() ?? null,
  cancelledReason: booking.cancelledReason,
  payment: booking.payments[0] ? toPaymentDto(booking.payments[0]) : null,
})

export const toEventBookingDto = (
  booking: BookingWithUser,
  waitlistPosition: number | null,
): EventBookingDto => ({
  id: booking.id,
  status: booking.status,
  user: toPublicUser(booking.user),
  /** Эта форма отдаётся только организатору события и администратору. */
  contactPhone: booking.user.phone,
  notes: booking.notes,
  waitlistPosition: booking.status === 'waitlisted' ? waitlistPosition : null,
  createdAt: booking.createdAt.toISOString(),
})
