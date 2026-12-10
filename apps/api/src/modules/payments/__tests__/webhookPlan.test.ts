import { describe, expect, it } from 'vitest'
import type { WebhookPlanInput } from '../webhookPlan.js'
import { planWebhook } from '../webhookPlan.js'

/** Типичная ситуация: платёж создан, бронь ждёт оплаты, провайдер сообщил успех. */
const base: WebhookPlanInput = {
  payment: { status: 'pending', totalKopecks: 123600 },
  booking: { status: 'pending' },
  remote: { status: 'succeeded', amountKopecks: 123600 },
  hasOtherSucceededPayment: false,
}

const plan = (patch: Partial<WebhookPlanInput>) => planWebhook({ ...base, ...patch })

describe('planWebhook', () => {
  it('успешная оплата закрепляет место', () => {
    expect(plan({})).toEqual({
      paymentStatus: 'succeeded',
      bookingStatus: 'paid',
      releasesSeat: false,
      refundKopecks: null,
      warning: null,
    })
  })

  it('повтор того же уведомления ничего не меняет', () => {
    const result = plan({ payment: { status: 'succeeded', totalKopecks: 123600 } })
    expect(result.paymentStatus).toBeNull()
    expect(result.bookingStatus).toBeNull()
    expect(result.refundKopecks).toBeNull()
  })

  it('опоздавшее старое уведомление не откатывает статус', () => {
    const result = plan({
      payment: { status: 'succeeded', totalKopecks: 123600 },
      remote: { status: 'pending', amountKopecks: 123600 },
    })
    expect(result.paymentStatus).toBeNull()
  })

  it('failed после succeeded — подозрительно, ничего не трогаем', () => {
    const result = plan({
      payment: { status: 'succeeded', totalKopecks: 123600 },
      remote: { status: 'failed', amountKopecks: 123600 },
    })
    expect(result.paymentStatus).toBeNull()
    expect(result.warning).toBe('impossible_transition')
  })

  it('неудачная оплата не трогает бронь', () => {
    const result = plan({ remote: { status: 'failed', amountKopecks: 123600 } })
    expect(result.paymentStatus).toBe('failed')
    expect(result.bookingStatus).toBeNull()
  })

  it('оплата отменённой брони возвращается', () => {
    const result = plan({ booking: { status: 'cancelled' } })
    expect(result.paymentStatus).toBe('succeeded')
    expect(result.bookingStatus).toBeNull()
    expect(result.refundKopecks).toBe(123600)
    expect(result.warning).toBe('booking_not_payable')
  })

  it('второй платёж за уже оплаченную бронь возвращается', () => {
    const result = plan({ booking: { status: 'paid' } })
    expect(result.bookingStatus).toBeNull()
    expect(result.refundKopecks).toBe(123600)
  })

  it('при несовпадении суммы место не подтверждается, возвращается списанное', () => {
    const result = plan({ remote: { status: 'succeeded', amountKopecks: 100 } })
    expect(result.bookingStatus).toBeNull()
    expect(result.refundKopecks).toBe(100)
    expect(result.warning).toBe('amount_mismatch')
  })

  it('возврат по отменённой брони переводит её в refunded', () => {
    const result = plan({
      payment: { status: 'succeeded', totalKopecks: 123600 },
      booking: { status: 'cancelled' },
      remote: { status: 'refunded', amountKopecks: 123600 },
    })
    expect(result.paymentStatus).toBe('refunded')
    expect(result.bookingStatus).toBe('refunded')
    expect(result.releasesSeat).toBe(false)
  })

  it('возврат из кабинета провайдера по оплаченной брони освобождает место', () => {
    const result = plan({
      payment: { status: 'succeeded', totalKopecks: 123600 },
      booking: { status: 'paid' },
      remote: { status: 'refunded', amountKopecks: 123600 },
    })
    expect(result.bookingStatus).toBe('refunded')
    expect(result.releasesSeat).toBe(true)
  })

  it('возврат лишнего платежа не отнимает место, оплаченное другим', () => {
    const result = plan({
      payment: { status: 'succeeded', totalKopecks: 123600 },
      booking: { status: 'paid' },
      remote: { status: 'refunded', amountKopecks: 123600 },
      hasOtherSucceededPayment: true,
    })
    expect(result.paymentStatus).toBe('refunded')
    expect(result.bookingStatus).toBeNull()
    expect(result.releasesSeat).toBe(false)
  })
})
