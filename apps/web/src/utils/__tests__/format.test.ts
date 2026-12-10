import { describe, expect, it } from 'vitest'
import { formatDateTime, formatMoney } from '../format'

/** Intl разделяет разряды неразрывным пробелом — сравниваем без оглядки на его вид. */
const plain = (value: string) => value.replace(/\s/g, ' ')

describe('formatMoney', () => {
  it('целые рубли без копеек', () => {
    expect(plain(formatMoney(123600, 'ru'))).toBe('1 236 ₽')
  })

  it('копейки печатаются, если они есть', () => {
    expect(plain(formatMoney(123650, 'ru'))).toBe('1 236,50 ₽')
  })

  it('ноль', () => {
    expect(plain(formatMoney(0, 'ru'))).toBe('0 ₽')
  })
})

describe('formatDateTime', () => {
  it('показывает дату и время в заданном поясе', () => {
    const text = formatDateTime('2026-12-01T16:00:00.000Z', 'ru', 'Europe/Moscow')
    expect(text).toContain('19:00')
    expect(text).toContain('1')
  })
})
