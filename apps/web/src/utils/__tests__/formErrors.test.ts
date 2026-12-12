import { describe, expect, it } from 'vitest'
import { createEventSchema } from '@tennis/shared'
import { issueText, issuesToFields } from '../formErrors'
import { eventFormField } from '../eventForm'

describe('issuesToFields', () => {
  it('раскладывает ошибки по полям, первая выигрывает', () => {
    expect(
      issuesToFields([
        { path: ['email'], message: 'Проверьте адрес' },
        { path: ['email'], message: 'Вторая ошибка' },
        { path: ['venue', 'name'], message: 'Короткое название' },
        { path: [], message: 'Общая ошибка' },
      ]),
    ).toEqual({
      email: 'Проверьте адрес',
      'venue.name': 'Короткое название',
      _: 'Общая ошибка',
    })
  })
})

describe('issueText', () => {
  it('переводит ошибки настоящих схем регистрации и входа', async () => {
    const { registerSchema, loginSchema } = await import('@tennis/shared')

    const register = registerSchema.safeParse({
      email: 'not-an-email',
      password: 'short',
      displayName: 'A',
      level: 'pro',
    })
    expect(register.success).toBe(false)
    // Как в форме: на поле показывается первая ошибка.
    const keys: Record<string, string | undefined> = {}
    for (const issue of register.error?.issues ?? [])
      keys[String(issue.path[0])] ??= issueText(issue)?.key
    expect(keys).toEqual({
      email: 'validation.email',
      password: 'validation.passwordMin',
      displayName: 'validation.nameMin',
      level: 'validation.level',
    })

    const noDigit = registerSchema.safeParse({
      email: 'a@b.cd',
      password: 'onlyletters',
      displayName: 'Анна',
    })
    expect(noDigit.error?.issues.map((issue) => issueText(issue)?.key)).toEqual([
      'validation.passwordDigit',
    ])

    const noLetter = registerSchema.safeParse({
      email: 'a@b.cd',
      password: '12345678',
      displayName: 'Анна',
    })
    expect(noLetter.error?.issues.map((issue) => issueText(issue)?.key)).toEqual([
      'validation.passwordLetter',
    ])

    const login = loginSchema.safeParse({ email: 'a@b.cd', password: '' })
    expect(login.error?.issues.map((issue) => issueText(issue)?.key)).toEqual([
      'validation.passwordRequired',
    ])
  })

  it('минимум длины попадает в подстановку', () => {
    expect(issueText({ path: ['password'], message: '', code: 'too_small', minimum: 8 })).toEqual({
      key: 'validation.passwordMin',
      values: { min: '8' },
    })
  })

  it('незнакомая ошибка — null, и issuesToFields берёт исходное сообщение', () => {
    const issue = { path: ['phone'], message: 'Телефон в формате +7…', code: 'invalid_format' }
    expect(issueText(issue)).toBeNull()
    expect(issuesToFields([issue], () => undefined)).toEqual({ phone: 'Телефон в формате +7…' })
  })
})

describe('issueText — форма события', () => {
  it('реальные ошибки createEventSchema получают свои фразы', () => {
    const parsed = createEventSchema.safeParse({
      title: 'Ам',
      description: 'Коротко',
      startsAt: '2020-01-01T10:00:00.000Z',
      durationMinutes: undefined,
      venue: { name: 'К', address: 'ул. Садовая, 1', coordinates: { lat: 120, lng: 37.6 } },
      priceKopecks: 2_000_000,
      maxPlayers: 1,
      level: 'beginner',
      format: 'american',
    })
    const keys = Object.fromEntries(
      (parsed.error?.issues ?? []).map((issue) => {
        const field = eventFormField(issue.path)
        return [field, issueText({ ...issue, path: [field] })?.key]
      }),
    )
    expect(keys).toEqual({
      title: 'validation.titleMin',
      description: 'validation.descriptionMin',
      durationMinutes: 'validation.required',
      venueName: 'validation.venueNameMin',
      lat: 'validation.lat',
      priceRubles: 'validation.priceMax',
      maxPlayers: 'validation.playersMin',
    })
  })

  it('дата в прошлом — своя фраза', () => {
    const parsed = createEventSchema.safeParse({
      title: 'Американка',
      description: 'Играем пары, меняемся каждый гейм.',
      startsAt: '2020-01-01T10:00:00.000Z',
      durationMinutes: 120,
      venue: { name: 'Корт', address: 'ул. Садовая, 1', coordinates: { lat: 55, lng: 37 } },
      priceKopecks: 0,
      maxPlayers: 8,
      level: 'beginner',
      format: 'american',
    })
    expect(parsed.error?.issues.map((issue) => issueText(issue)?.key)).toEqual([
      'validation.startsAtPast',
    ])
  })
})
