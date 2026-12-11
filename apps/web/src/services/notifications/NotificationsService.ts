import type { NotificationList } from '@tennis/shared'
import { ServiceCore } from '../core/ServiceCore'

/** Уведомления текущего пользователя — для колокольчика в шапке. */
export class NotificationsService extends ServiceCore {
  list(signal?: AbortSignal): Promise<NotificationList> {
    return this.get<NotificationList>('/notifications', undefined, signal)
  }

  markRead(id: string): Promise<void> {
    return this.post<void>(`/notifications/${encodeURIComponent(id)}/read`)
  }

  markAllRead(): Promise<void> {
    return this.post<void>('/notifications/read-all')
  }
}
