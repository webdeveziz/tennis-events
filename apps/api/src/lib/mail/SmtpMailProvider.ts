import nodemailer from 'nodemailer'
import type { Transporter } from 'nodemailer'
import type { MailMessage, MailProvider } from './MailProvider.js'

/**
 * Отправка по SMTP — стандартному протоколу почты. Подходит любой почтовый
 * сервис: Яндекс 360, Mail.ru для бизнеса, Unisender, собственный сервер.
 *
 * nodemailer держит соединение и переиспользует его между письмами
 * (`pool: true`), поэтому пачка уведомлений не открывает соединение на
 * каждое письмо.
 */
export interface SmtpSettings {
  host: string
  port: number
  secure: boolean
  user: string | undefined
  password: string | undefined
  from: string
}

/** Дольше ждать почтовый сервер нет смысла — письмо повторится следующим проходом. */
const TIMEOUT_MS = 15_000

export class SmtpMailProvider implements MailProvider {
  readonly name = 'smtp'
  private readonly transporter: Transporter

  constructor(private readonly settings: SmtpSettings) {
    this.transporter = nodemailer.createTransport({
      host: settings.host,
      port: settings.port,
      secure: settings.secure,
      auth: settings.user ? { user: settings.user, pass: settings.password ?? '' } : undefined,
      pool: true,
      connectionTimeout: TIMEOUT_MS,
      greetingTimeout: TIMEOUT_MS,
      socketTimeout: TIMEOUT_MS,
    })
  }

  async send(message: MailMessage): Promise<void> {
    await this.transporter.sendMail({
      from: this.settings.from,
      to: message.to,
      subject: message.subject,
      text: message.text,
    })
  }
}
