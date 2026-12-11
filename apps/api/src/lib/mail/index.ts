import { env } from '../../config/env.js'
import type { MailProvider } from './MailProvider.js'
import { MockMailProvider } from './MockMailProvider.js'
import { SmtpMailProvider } from './SmtpMailProvider.js'

/**
 * Выбор почтового провайдера по MAIL_PROVIDER. Один экземпляр на процесс.
 *
 * SMTP_HOST здесь гарантированно есть: при MAIL_PROVIDER=smtp без него
 * config/env.ts не даст серверу стартовать.
 */
const createProvider = (): MailProvider => {
  if (env.MAIL_PROVIDER === 'smtp') {
    return new SmtpMailProvider({
      host: env.SMTP_HOST!,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      user: env.SMTP_USER,
      password: env.SMTP_PASSWORD,
      from: env.MAIL_FROM,
    })
  }

  return new MockMailProvider()
}

export const mailProvider: MailProvider = createProvider()

export { MockMailProvider } from './MockMailProvider.js'
export type { MailMessage, MailProvider } from './MailProvider.js'
