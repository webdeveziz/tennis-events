import type { NotificationType, Prisma } from '@prisma/client'
import { prisma } from '../../db/prisma.js'
import type { Tx } from '../bookings/bookings.repository.js'
import type { NotificationRow, NotificationWithEmail } from './dto/notification.dto.js'

/**
 * Доступ к данным уведомлений.
 *
 * Создание уведомления принимает `tx`: оно пишется в той же транзакции, что
 * и изменение, о котором сообщает. Тогда не бывает ни «бронь отменили, а
 * уведомления нет», ни «уведомление пришло, а транзакция откатилась».
 */

export interface NewNotification {
  userId: string
  type: NotificationType
  data: Prisma.InputJsonValue
}

export const createNotifications = async (tx: Tx, rows: NewNotification[]): Promise<void> => {
  if (rows.length === 0) return
  await tx.notification.createMany({ data: rows })
}

export const findLatestOfUser = (userId: string, take: number): Promise<NotificationRow[]> =>
  prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: 'desc' },
    take,
  })

export const countUnreadOfUser = (userId: string): Promise<number> =>
  prisma.notification.count({ where: { userId, readAt: null } })

/**
 * Отметить прочитанным. Условие на владельца — внутри запроса: чужое
 * уведомление просто не найдётся, и отдельной проверки прав не нужно.
 */
export const markRead = async (id: string, userId: string, at: Date): Promise<boolean> => {
  const { count } = await prisma.notification.updateMany({
    where: { id, userId, readAt: null },
    data: { readAt: at },
  })
  return count > 0
}

export const markAllRead = (userId: string, at: Date) =>
  prisma.notification.updateMany({ where: { userId, readAt: null }, data: { readAt: at } })

// ───────────────────────────── отправка писем ─────────────────────────────

/** Неотправленное письмо, которое можно брать в работу. */
const emailPending = (maxAttempts: number, staleBefore: Date, notOlderThan: Date) =>
  ({
    emailedAt: null,
    emailAttempts: { lt: maxAttempts },
    createdAt: { gte: notOlderThan },
    OR: [{ emailClaimedAt: null }, { emailClaimedAt: { lt: staleBefore } }],
  }) satisfies Prisma.NotificationWhereInput

export const findEmailCandidates = (params: {
  maxAttempts: number
  staleBefore: Date
  notOlderThan: Date
  take: number
}): Promise<Array<{ id: string }>> =>
  prisma.notification.findMany({
    where: emailPending(params.maxAttempts, params.staleBefore, params.notOlderThan),
    orderBy: { createdAt: 'asc' },
    select: { id: true },
    take: params.take,
  })

/**
 * Взять письмо в работу — атомарно.
 *
 * Условие повторяется прямо в UPDATE: если два экземпляра API одновременно
 * нашли одно и то же письмо, база пропустит только первый UPDATE, второй
 * изменит ноль строк. Так одно письмо не уходит дважды.
 */
export const claimEmail = async (params: {
  id: string
  now: Date
  maxAttempts: number
  staleBefore: Date
  notOlderThan: Date
}): Promise<boolean> => {
  const { count } = await prisma.notification.updateMany({
    where: {
      id: params.id,
      ...emailPending(params.maxAttempts, params.staleBefore, params.notOlderThan),
    },
    data: { emailClaimedAt: params.now },
  })
  return count > 0
}

export const findWithEmail = (id: string): Promise<NotificationWithEmail | null> =>
  prisma.notification.findUnique({
    where: { id },
    include: { user: { select: { email: true } } },
  })

export const markEmailed = (id: string, at: Date) =>
  prisma.notification.update({ where: { id }, data: { emailedAt: at, emailLastError: null } })

/** Неудача: попытка засчитана, письмо освобождено для следующего прохода. */
export const markEmailFailed = (id: string, error: string) =>
  prisma.notification.update({
    where: { id },
    data: {
      emailAttempts: { increment: 1 },
      emailClaimedAt: null,
      emailLastError: error.slice(0, 500),
    },
  })
