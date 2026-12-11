import { describe, expect, it } from 'vitest'
import { NOTIFICATION_TYPES } from '@tennis/shared'
import type { TemplateContext } from '../emailTemplates.js'
import { renderEmail } from '../emailTemplates.js'

const ctx: TemplateContext = {
  appUrl: 'https://tennis.example',
  formatDateTime: (iso) => `[${iso}]`,
  formatMoney: (kopecks) => `${kopecks / 100} ₽`,
}

const data = {
  bookingId: 'b1',
  eventId: 'e1',
  eventTitle: 'Американка вечером',
  eventStartsAt: '2026-12-12T16:00:00.000Z',
  paymentDueAt: '2026-12-10T19:30:00.000Z',
  amountKopecks: 185400,
}

describe('renderEmail', () => {
  it('у каждого типа есть тема, название события и ссылка', () => {
    for (const type of NOTIFICATION_TYPES) {
      const email = renderEmail(type, data, ctx)
      expect(email.subject).toContain('Американка вечером')
      expect(email.text).toContain('https://tennis.example/')
    }
  })

  it('место из очереди называет срок оплаты и ведёт на бронь', () => {
    const email = renderEmail('seat_offered', data, ctx)
    expect(email.subject).toContain('[2026-12-10T19:30:00.000Z]')
    expect(email.text).toContain('лист')
    expect(email.text).toContain('https://tennis.example/bookings/b1')
  })

  it('бесплатное место из очереди не просит оплатить', () => {
    const email = renderEmail('seat_offered', { ...data, confirmed: true }, ctx)
    expect(email.text).toContain('закреплено')
    expect(email.text).not.toContain('Оплатите')
  })

  it('истёкший срок ведёт на событие — чтобы записаться снова', () => {
    const email = renderEmail('payment_expired', data, ctx)
    expect(email.text).toContain('https://tennis.example/events/e1')
  })

  it('возврат называет сумму', () => {
    expect(renderEmail('refund_succeeded', data, ctx).text).toContain('1854 ₽')
  })

  it('без необязательных данных письмо всё равно собирается', () => {
    const email = renderEmail('event_cancelled', {}, ctx)
    expect(email.subject).toContain('событие')
    expect(email.text).toContain('https://tennis.example/bookings')
  })
})
