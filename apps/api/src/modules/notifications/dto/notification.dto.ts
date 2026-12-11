import type { Notification } from '@prisma/client'
import type { NotificationData, NotificationDto } from '@tennis/shared'

export type NotificationRow = Notification
export type NotificationWithEmail = Notification & { user: { email: string } }

/**
 * В базе `data` — произвольный JSON. Пишет его только наш код (через
 * `notify`), поэтому форма известна, и приведение к NotificationData здесь
 * честное, а не «на авось».
 */
export const toNotificationDto = (row: NotificationRow): NotificationDto => ({
  id: row.id,
  type: row.type,
  data: row.data as NotificationData,
  createdAt: row.createdAt.toISOString(),
  readAt: row.readAt?.toISOString() ?? null,
})
