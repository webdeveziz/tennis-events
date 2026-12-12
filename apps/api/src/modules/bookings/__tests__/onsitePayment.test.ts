import { describe, expect, it } from 'vitest'
import { onsiteMarkBlocker } from '../onsitePayment.js'

const base = { status: 'paid' as const, priceKopecks: 150000, paidOnline: false }

describe('onsiteMarkBlocker', () => {
  it('закреплённое платное место без онлайн-оплаты — отметить можно', () => {
    expect(onsiteMarkBlocker(base)).toBeNull()
  })

  it('место не закреплено — нельзя', () => {
    for (const status of ['pending', 'waitlisted', 'cancelled', 'refunded'] as const) {
      expect(onsiteMarkBlocker({ ...base, status })).toBe('not_paid')
    }
  })

  it('участие бесплатное — отмечать нечего', () => {
    expect(onsiteMarkBlocker({ ...base, priceKopecks: 0 })).toBe('free')
  })

  it('оплачено на сайте — вторая отметка о тех же деньгах не нужна', () => {
    expect(onsiteMarkBlocker({ ...base, paidOnline: true })).toBe('paid_online')
  })
})
