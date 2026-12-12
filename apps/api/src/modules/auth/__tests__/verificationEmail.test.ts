import { describe, expect, it } from 'vitest'
import { verificationEmail, verificationLink } from '../verificationEmail.js'

describe('verificationEmail', () => {
  it('ссылка ведёт на страницу сайта и не ломается от слэша в конце адреса', () => {
    expect(verificationLink('http://localhost:5173/', 'abc')).toBe(
      'http://localhost:5173/verify-email?token=abc',
    )
  })

  it('токен экранируется в ссылке', () => {
    expect(verificationLink('https://t.example', 'a+b/c=')).toBe(
      'https://t.example/verify-email?token=a%2Bb%2Fc%3D',
    )
  })

  it('в письме есть адресат, имя и ссылка', () => {
    const mail = verificationEmail({ to: 'a@b.c', displayName: 'Анна', link: 'https://x/y' })
    expect(mail.to).toBe('a@b.c')
    expect(mail.text).toContain('Анна')
    expect(mail.text).toContain('https://x/y')
  })
})
