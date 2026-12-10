import { describe, expect, it } from 'vitest'
import { eventEndsAt, isEventFinished } from '../eventTiming.js'

const startsAt = new Date('2026-12-10T18:00:00.000Z')
const event = { startsAt, durationMinutes: 90 }

describe('eventEndsAt', () => {
  it('начало плюс длительность', () => {
    expect(eventEndsAt(event)).toEqual(new Date('2026-12-10T19:30:00.000Z'))
  })
})

describe('isEventFinished', () => {
  it('до начала — не прошло', () => {
    expect(isEventFinished(event, new Date('2026-12-10T17:00:00.000Z'))).toBe(false)
  })

  it('идёт прямо сейчас — ещё не прошло', () => {
    expect(isEventFinished(event, new Date('2026-12-10T19:00:00.000Z'))).toBe(false)
  })

  it('в момент окончания и позже — прошло', () => {
    expect(isEventFinished(event, new Date('2026-12-10T19:30:00.000Z'))).toBe(true)
    expect(isEventFinished(event, new Date('2026-12-11T10:00:00.000Z'))).toBe(true)
  })
})
