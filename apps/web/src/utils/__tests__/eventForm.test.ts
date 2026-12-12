import { describe, expect, it } from 'vitest'
import {
  changedFields,
  emptyEventForm,
  eventFormField,
  fromEvent,
  rublesToKopecks,
  toEventInput,
} from '../eventForm'

const event = {
  title: 'Американка в субботу',
  description: 'Играем пары, меняемся каждый гейм.',
  startsAt: '2026-12-20T09:00:00.000Z',
  durationMinutes: 120,
  venue: {
    name: 'Корт у парка',
    address: 'ул. Садовая, 1',
    coordinates: { lat: 55.75, lng: 37.61 },
  },
  priceKopecks: 150050,
  maxPlayers: 8,
  level: 'intermediate' as const,
  format: 'american' as const,
}

describe('rublesToKopecks', () => {
  it('переводит без погрешности плавающей точки', () => {
    expect(rublesToKopecks(12.3)).toBe(1230)
    expect(rublesToKopecks(1500.5)).toBe(150050)
    expect(rublesToKopecks(0)).toBe(0)
  })
})

describe('toEventInput / fromEvent', () => {
  it('событие → форма → запрос даёт то же событие', () => {
    expect(toEventInput(fromEvent(event))).toEqual(event)
  })

  it('пустые поля уходят как undefined — их поймает схема', () => {
    const input = toEventInput({ ...emptyEventForm(), priceRubles: null, lat: null })
    expect(input.priceKopecks).toBeUndefined()
    expect(input.startsAt).toBeUndefined()
    expect(input.venue.coordinates.lat).toBeUndefined()
  })
})

describe('changedFields', () => {
  it('ничего не меняли — пусто', () => {
    expect(changedFields(event, { ...event })).toEqual({})
  })

  it('отдаёт только изменённое; площадку — целиком', () => {
    const after = {
      ...event,
      title: 'Новое название',
      venue: { ...event.venue, name: 'Другой корт' },
    }
    expect(changedFields(event, after)).toEqual({ title: 'Новое название', venue: after.venue })
  })

  it('дата не менялась — не уходит: начавшееся событие можно править', () => {
    expect(changedFields(event, { ...event, maxPlayers: 10 })).not.toHaveProperty('startsAt')
  })
})

describe('eventFormField', () => {
  it('переводит вложенные пути API в плоские поля формы', () => {
    expect(eventFormField(['venue', 'name'])).toBe('venueName')
    expect(eventFormField(['venue', 'coordinates', 'lng'])).toBe('lng')
    expect(eventFormField(['priceKopecks'])).toBe('priceRubles')
    expect(eventFormField(['title'])).toBe('title')
  })
})
