import { logger } from '../logger.js'
import type { MailMessage, MailProvider } from './MailProvider.js'

/**
 * Заглушка почты — ТОЛЬКО для разработки.
 *
 * Письма никуда не уходят: каждое пишется в лог и складывается в память, а
 * их можно посмотреть на странице `/api/notifications/dev-mailbox`. Так
 * проверяется весь путь уведомления — от события в базе до текста письма —
 * без настоящего почтового сервера. В продакшене заглушку не даст включить
 * проверка в config/env.ts.
 */

export interface SentMail extends MailMessage {
  sentAt: Date
}

/** Сколько последних писем держать в памяти — dev-ящику больше не нужно. */
const MAILBOX_SIZE = 50

export class MockMailProvider implements MailProvider {
  readonly name = 'mock'
  private readonly sent: SentMail[] = []

  async send(message: MailMessage): Promise<void> {
    this.sent.unshift({ ...message, sentAt: new Date() })
    this.sent.length = Math.min(this.sent.length, MAILBOX_SIZE)

    logger.info({ to: message.to, subject: message.subject }, 'Заглушка почты: письмо «отправлено»')
  }

  /** Последние письма, свежие сверху. */
  mailbox(): readonly SentMail[] {
    return this.sent
  }
}
