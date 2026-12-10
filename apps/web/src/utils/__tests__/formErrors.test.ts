import { describe, expect, it } from 'vitest'
import { issuesToFields } from '../formErrors'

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
