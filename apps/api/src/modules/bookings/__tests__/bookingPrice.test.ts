import { describe, expect, it } from 'vitest'
import { bookingBasePrice } from '../bookingPrice.js'

describe('bookingBasePrice', () => {
  it('цена не менялась — платится она', () => {
    expect(bookingBasePrice(180000, 180000)).toBe(180000)
  })

  it('подорожание после записи игрока не касается', () => {
    expect(bookingBasePrice(180000, 200000)).toBe(180000)
  })

  it('скидка после записи — касается', () => {
    expect(bookingBasePrice(180000, 150000)).toBe(150000)
  })

  it('событие стало бесплатным — платить нечего', () => {
    expect(bookingBasePrice(180000, 0)).toBe(0)
  })

  it('записался на бесплатное — потом цену назначили, но не для него', () => {
    expect(bookingBasePrice(0, 150000)).toBe(0)
  })

  it('старая бронь без зафиксированной цены платит текущую', () => {
    expect(bookingBasePrice(null, 150000)).toBe(150000)
  })
})
