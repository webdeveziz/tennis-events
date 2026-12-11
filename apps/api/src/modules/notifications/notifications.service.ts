import type { NotificationData, NotificationList, NotificationType } from '@tennis/shared'
import { env } from '../../config/env.js'
import {
  EMAIL_BATCH_SIZE,
  EMAIL_CLAIM_STALE_MS,
  EMAIL_MAX_AGE_MS,
  EMAIL_MAX_ATTEMPTS,
  MAIL_TIME_ZONE,
  NOTIFICATIONS_LIST_LIMIT,
} from '../../config/notifications.js'
import { NotFoundError } from '../../errors/AppError.js'
import { logger } from '../../lib/logger.js'
import { MockMailProvider, mailProvider } from '../../lib/mail/index.js'
import type { Actor } from '../../types/actor.js'
import type { Tx } from '../bookings/bookings.repository.js'
import { toNotificationDto } from './dto/notification.dto.js'
import { renderEmail } from './emailTemplates.js'
import * as repo from './notifications.repository.js'

/**
 * Уведомления: создание, колокольчик и отправка писем.
 *
 * Путь уведомления:
 *
 *   1. Домен (брони, платежи, события) что-то меняет и в ТОЙ ЖЕ транзакции
 *      зовёт `notify` — уведомление записывается в базу.
 *   2. Колокольчик в приложении читает его сразу.
 *   3. Фоновая задача `sendPendingEmails` раз в 15 секунд забирает
 *      неотправленные и шлёт письма.
 *
 * Почему письма не отправляются прямо в шаге 1. Почтовый сервер может
 * отвечать секундами или лежать — держать на это время транзакцию и
 * блокировку события нельзя. А если транзакция потом откатится, письмо уже
 * ушло бы о том, чего не случилось. Поэтому в транзакции — только запись в
 * базу, а внешний мир — потом. Этот приём называется transactional outbox.
 */

// ───────────────────────────── создание ─────────────────────────────

/** Что о событии и брони кладётся в уведомление — копия на момент события. */
export const aboutBooking = (
  booking: { id: string },
  event: { id: string; title: string; startsAt: Date },
  extra: Omit<NotificationData, 'bookingId' | 'eventId' | 'eventTitle' | 'eventStartsAt'> = {},
): NotificationData => ({
  bookingId: booking.id,
  eventId: event.id,
  eventTitle: event.title,
  eventStartsAt: event.startsAt.toISOString(),
  ...extra,
})

export interface NotificationInput {
  userId: string
  type: NotificationType
  data: NotificationData
}

/** Записать уведомления в той же транзакции, что и изменение, о котором они сообщают. */
export const notify = (tx: Tx, items: NotificationInput | NotificationInput[]): Promise<void> =>
  repo.createNotifications(
    tx,
    (Array.isArray(items) ? items : [items]).map((item) => ({
      userId: item.userId,
      type: item.type,
      data: item.data as Record<string, string | number | boolean>,
    })),
  )

// ───────────────────────────── колокольчик ─────────────────────────────

export const listMine = async (actor: Actor): Promise<NotificationList> => {
  const [rows, unreadCount] = await Promise.all([
    repo.findLatestOfUser(actor.id, NOTIFICATIONS_LIST_LIMIT),
    repo.countUnreadOfUser(actor.id),
  ])
  return { items: rows.map(toNotificationDto), unreadCount }
}

/**
 * Отметить прочитанным. Повторная отметка и чужое уведомление — не ошибка,
 * а пустая операция: клиенту нечего с этим делать, а по ответу «не найдено»
 * можно было бы перебирать чужие идентификаторы.
 */
export const markRead = async (id: string, actor: Actor): Promise<void> => {
  await repo.markRead(id, actor.id, new Date())
}

export const markAllRead = async (actor: Actor): Promise<void> => {
  await repo.markAllRead(actor.id, new Date())
}

// ───────────────────────────── письма ─────────────────────────────

const dateTimeFormat = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: MAIL_TIME_ZONE,
})

const moneyFormat = new Intl.NumberFormat('ru-RU', {
  style: 'currency',
  currency: 'RUB',
  maximumFractionDigits: 2,
})

const templateContext = {
  appUrl: env.APP_PUBLIC_URL,
  formatDateTime: (iso: string) => dateTimeFormat.format(new Date(iso)),
  // Деление на 100 — только для показа: считаются деньги в копейках.
  formatMoney: (kopecks: number) => moneyFormat.format(kopecks / 100),
}

/**
 * Отправить накопившиеся письма. Вызывается раз в 15 секунд (server.ts).
 *
 * Каждое письмо сначала атомарно берётся в работу (`claimEmail`) — поэтому
 * несколько экземпляров API не отправят одно письмо дважды. Неудача не
 * теряет письмо: попытка засчитывается, и следующий проход пробует снова,
 * до `EMAIL_MAX_ATTEMPTS` раз. Уведомление в приложении есть в любом случае.
 *
 * Возвращает число отправленных писем.
 */
export const sendPendingEmails = async (now = new Date()): Promise<number> => {
  const window = {
    now,
    maxAttempts: EMAIL_MAX_ATTEMPTS,
    staleBefore: new Date(now.getTime() - EMAIL_CLAIM_STALE_MS),
    notOlderThan: new Date(now.getTime() - EMAIL_MAX_AGE_MS),
  }
  const candidates = await repo.findEmailCandidates({ ...window, take: EMAIL_BATCH_SIZE })
  let sent = 0

  for (const { id } of candidates) {
    if (!(await repo.claimEmail({ id, ...window }))) continue

    const notification = await repo.findWithEmail(id)
    if (!notification) continue

    try {
      const content = renderEmail(
        notification.type,
        notification.data as NotificationData,
        templateContext,
      )
      await mailProvider.send({ to: notification.user.email, ...content })
      await repo.markEmailed(id, new Date())
      sent += 1
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      await repo.markEmailFailed(id, message)
      logger.warn({ notificationId: id, err: error }, 'Письмо не отправлено — повторим позже')
    }
  }

  if (sent > 0) logger.info({ sent }, 'Отправлены письма-уведомления')
  return sent
}

/** Последние письма заглушки — для dev-страницы. С настоящей почтой этой страницы нет. */
export const devMailbox = (): ReturnType<MockMailProvider['mailbox']> => {
  if (!(mailProvider instanceof MockMailProvider)) throw new NotFoundError()
  return mailProvider.mailbox()
}
