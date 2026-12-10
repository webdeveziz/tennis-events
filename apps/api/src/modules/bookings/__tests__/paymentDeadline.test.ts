import { describe, expect, it } from 'vitest'
import { PAYMENT_GRACE_MINUTES, PAYMENT_TTL_MINUTES } from '../../../config/booking.js'
import { graceCutoff, isPaymentOverdue, paymentDueAtFor } from '../paymentDeadline.js'

const now = new Date('2026-12-10T12:00:00.000Z')
const minutes = (value: number) => value * 60_000

describe('paymentDueAtFor', () => {
  it('даёт полный срок, если событие нескоро', () => {
    const startsAt = new Date(now.getTime() + minutes(24 * 60))
    expect(paymentDueAtFor(now, startsAt).getTime()).toBe(
      now.getTime() + minutes(PAYMENT_TTL_MINUTES),
    )
  })

  it('не позже начала события', () => {
    const startsAt = new Date(now.getTime() + minutes(10))
    expect(paymentDueAtFor(now, startsAt)).toEqual(startsAt)
  })
})

describe('isPaymentOverdue', () => {
  const past = new Date(now.getTime() - 1)
  const future = new Date(now.getTime() + 1)

  it('просрочена только бронь pending с прошедшим сроком', () => {
    expect(isPaymentOverdue({ status: 'pending', paymentDueAt: past }, now)).toBe(true)
    expect(isPaymentOverdue({ status: 'pending', paymentDueAt: now }, now)).toBe(true)
  })

  it('срок ещё не прошёл', () => {
    expect(isPaymentOverdue({ status: 'pending', paymentDueAt: future }, now)).toBe(false)
  })

  it('без срока бронь не истекает', () => {
    expect(isPaymentOverdue({ status: 'pending', paymentDueAt: null }, now)).toBe(false)
  })

  it('оплаченная или отменённая бронь не истекает, даже если поле осталось', () => {
    for (const status of ['paid', 'waitlisted', 'cancelled', 'refunded'] as const) {
      expect(isPaymentOverdue({ status, paymentDueAt: past }, now)).toBe(false)
    }
  })
})

describe('graceCutoff', () => {
  it('отступает назад на время отсрочки', () => {
    expect(now.getTime() - graceCutoff(now).getTime()).toBe(minutes(PAYMENT_GRACE_MINUTES))
  })
})
