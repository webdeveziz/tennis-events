import type { BookingStatus } from '@tennis/shared'
import { PAYMENT_GRACE_MINUTES, PAYMENT_TTL_MINUTES } from '../../config/booking.js'

/**
 * Срок оплаты брони — чистые функции, без базы и часов: текущий момент
 * передаётся аргументом. Поэтому правила проверяются тестами напрямую.
 */

const MINUTE = 60_000

/**
 * До какого момента платить. Обычно — 30 минут с момента, когда бронь
 * получила место. Но не позже начала события: оплачивать игру, которая уже
 * идёт, бессмысленно, и место должно освободиться к старту.
 */
export const paymentDueAtFor = (now: Date, eventStartsAt: Date): Date =>
  new Date(Math.min(now.getTime() + PAYMENT_TTL_MINUTES * MINUTE, eventStartsAt.getTime()))

/** Срок прошёл, а бронь всё ещё ждёт оплаты. */
export const isPaymentOverdue = (
  booking: { status: BookingStatus; paymentDueAt: Date | null },
  now: Date,
): boolean =>
  booking.status === 'pending' &&
  booking.paymentDueAt !== null &&
  booking.paymentDueAt.getTime() <= now.getTime()

/**
 * Попытки оплаты, начатые после этого момента, ещё «живые»: человек может
 * стоять на странице банка. Бронь с такой попыткой не отменяем.
 */
export const graceCutoff = (now: Date): Date =>
  new Date(now.getTime() - PAYMENT_GRACE_MINUTES * MINUTE)
