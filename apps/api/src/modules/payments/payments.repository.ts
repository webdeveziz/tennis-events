import type { BookingStatus, PaymentStatus } from '@tennis/shared'
import type { Prisma } from '@prisma/client'
import { prisma } from '../../db/prisma.js'
import type { Tx } from '../bookings/bookings.repository.js'
import type { BookingWithEventRow, PaymentRow, PaymentWithBooking } from './dto/payment.dto.js'

/**
 * Доступ к данным домена платежей.
 *
 * Транзакция и блокировка события берутся из репозитория броней, а не
 * пишутся здесь заново. Причина не в экономии строк: оплата, отмена и
 * запись меняют одни и те же брони, и все они должны вставать в ОДНУ
 * очередь — за блокировку одной и той же строки события. Своя функция
 * блокировки здесь рано или поздно разошлась бы с той, и очередь
 * распалась бы на две.
 */
export { lockEvent, transaction } from '../bookings/bookings.repository.js'
export type { Tx } from '../bookings/bookings.repository.js'

/** Попытки оплаты, которые ещё могут закончиться списанием. */
const IN_FLIGHT: PaymentStatus[] = ['pending', 'processing']

const withBooking = { booking: { include: { event: true } } } satisfies Prisma.PaymentInclude

export const findBookingWithEvent = (id: string): Promise<BookingWithEventRow | null> =>
  prisma.booking.findUnique({ where: { id }, include: { event: true } })

/** Перечитать бронь внутри транзакции — после того как взята блокировка. */
export const findBookingInTx = (tx: Tx, id: string): Promise<BookingWithEventRow | null> =>
  tx.booking.findUnique({ where: { id }, include: { event: true } })

export const updateBookingStatus = (tx: Tx, id: string, status: BookingStatus) =>
  tx.booking.update({ where: { id }, data: { status } })

export const findPaymentById = (id: string): Promise<PaymentWithBooking | null> =>
  prisma.payment.findUnique({ where: { id }, include: withBooking })

export const findPaymentByProviderId = (
  providerPaymentId: string,
): Promise<PaymentWithBooking | null> =>
  prisma.payment.findUnique({ where: { providerPaymentId }, include: withBooking })

export const findPaymentInTx = (tx: Tx, id: string): Promise<PaymentWithBooking | null> =>
  tx.payment.findUnique({ where: { id }, include: withBooking })

/** Последняя незавершённая попытка оплаты брони. */
export const findInFlightPayment = (tx: Tx, bookingId: string): Promise<PaymentRow | null> =>
  tx.payment.findFirst({
    where: { bookingId, status: { in: IN_FLIGHT } },
    orderBy: { createdAt: 'desc' },
  })

/** Последний успешный платёж брони — его и возвращаем при отмене. */
export const findLatestSucceededPayment = (bookingId: string): Promise<PaymentRow | null> =>
  prisma.payment.findFirst({
    where: { bookingId, status: 'succeeded' },
    orderBy: { createdAt: 'desc' },
  })

/** Сколько у брони успешных платежей, не считая этого. */
export const countOtherSucceededPayments = (
  tx: Tx,
  bookingId: string,
  exceptPaymentId: string,
): Promise<number> =>
  tx.payment.count({
    where: { bookingId, status: 'succeeded', id: { not: exceptPaymentId } },
  })

export const createPayment = (
  tx: Tx,
  data: Prisma.PaymentUncheckedCreateInput,
): Promise<PaymentRow> => tx.payment.create({ data })

export const updatePayment = (id: string, data: Prisma.PaymentUpdateInput): Promise<PaymentRow> =>
  prisma.payment.update({ where: { id }, data })

export const updatePaymentInTx = (
  tx: Tx,
  id: string,
  data: Prisma.PaymentUpdateInput,
): Promise<PaymentRow> => tx.payment.update({ where: { id }, data })
