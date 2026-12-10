import { describe, expect, it } from 'vitest'
import { checkStatusTransition } from '../statusTransition.js'

describe('checkStatusTransition', () => {
  it('тот же статус — не смена, можно всегда', () => {
    expect(checkStatusTransition('published', 'published', 5)).toEqual({ allowed: true })
  })

  it('черновик можно опубликовать', () => {
    expect(checkStatusTransition('draft', 'published', 0)).toEqual({ allowed: true })
  })

  it('пустое событие можно снять с публикации', () => {
    expect(checkStatusTransition('published', 'draft', 0)).toEqual({ allowed: true })
  })

  it('событие с бронями снять с публикации нельзя', () => {
    expect(checkStatusTransition('published', 'draft', 1)).toEqual({
      allowed: false,
      reason: 'has_bookings',
    })
  })

  it('отменённое событие не возвращается ни в публикацию, ни в черновик', () => {
    for (const to of ['published', 'draft'] as const) {
      expect(checkStatusTransition('cancelled', to, 0)).toEqual({
        allowed: false,
        reason: 'cancelled',
      })
    }
  })

  it('прошедшее событие не возвращается', () => {
    expect(checkStatusTransition('completed', 'published', 0)).toEqual({
      allowed: false,
      reason: 'completed',
    })
  })
})
