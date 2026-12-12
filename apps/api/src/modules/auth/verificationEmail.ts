import type { MailMessage } from '../../lib/mail/index.js'
import { EMAIL_VERIFICATION_TTL_HOURS } from '../../config/auth.js'

/**
 * Письмо «подтвердите почту». Чистая функция: адрес, имя и ссылка на входе —
 * готовое письмо на выходе. Отправляет его сервис.
 *
 * Ссылка ведёт на страницу сайта, а не прямо в API: страница сама отправит
 * токен на сервер и покажет человеку понятный результат.
 */
export const verificationEmail = (params: {
  to: string
  displayName: string
  link: string
}): MailMessage => ({
  to: params.to,
  subject: 'Подтвердите почту — Tennis Events',
  text: [
    `${params.displayName}, здравствуйте!`,
    '',
    'Чтобы подтвердить адрес почты, откройте ссылку:',
    params.link,
    '',
    `Ссылка действует ${EMAIL_VERIFICATION_TTL_HOURS} часа. Если вы не регистрировались в Tennis Events, просто удалите это письмо.`,
  ].join('\n'),
})

/** Ссылка подтверждения на сайте. */
export const verificationLink = (appUrl: string, rawToken: string): string =>
  `${appUrl.replace(/\/$/, '')}/verify-email?token=${encodeURIComponent(rawToken)}`
