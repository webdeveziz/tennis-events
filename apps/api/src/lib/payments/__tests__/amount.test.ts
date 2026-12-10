import { describe, expect, it } from 'vitest'
import { amountToKopecks, kopecksToAmount } from '../amount.js'

describe('kopecksToAmount', () => {
  it('дополняет копейки нулями', () => {
    expect(kopecksToAmount(0)).toBe('0.00')
    expect(kopecksToAmount(5)).toBe('0.05')
    expect(kopecksToAmount(123600)).toBe('1236.00')
    expect(kopecksToAmount(123456)).toBe('1234.56')
  })

  it('не принимает дробные и отрицательные суммы', () => {
    expect(() => kopecksToAmount(1.5)).toThrow()
    expect(() => kopecksToAmount(-1)).toThrow()
  })
})

describe('amountToKopecks', () => {
  it('разбирает сумму без плавающей точки', () => {
    expect(amountToKopecks('1236.00')).toBe(123600)
    expect(amountToKopecks('1234.56')).toBe(123456)
    // 0.1 + 0.2 — классический случай, где деление на 100 ошиблось бы.
    expect(amountToKopecks('0.30')).toBe(30)
  })

  it('понимает короткую запись', () => {
    expect(amountToKopecks('12')).toBe(1200)
    expect(amountToKopecks('12.5')).toBe(1250)
  })

  it('отказывается от мусора', () => {
    expect(() => amountToKopecks('12,50')).toThrow()
    expect(() => amountToKopecks('-1.00')).toThrow()
    expect(() => amountToKopecks('1.234')).toThrow()
  })

  it('туда и обратно — без потерь', () => {
    for (const value of [0, 1, 99, 100, 101, 999_999, 100_000_000]) {
      expect(amountToKopecks(kopecksToAmount(value))).toBe(value)
    }
  })
})
