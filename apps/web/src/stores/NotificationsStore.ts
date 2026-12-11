import { makeAutoObservable, runInAction } from 'mobx'
import type { NotificationDto } from '@tennis/shared'
import { NOTIFICATIONS_POLL_INTERVAL_MS } from '@/config/constants'
import type { Services } from '@/services'
import { isAbortError } from '@/services'
import type { RootStore } from './RootStore'

/**
 * Уведомления текущего пользователя — колокольчик в шапке.
 *
 * Пока пользователь вошёл, стор раз в 30 секунд перечитывает список: так
 * новое уведомление появляется без перезагрузки страницы. Запускает и
 * останавливает опрос RootStore — по входу и выходу пользователя, — а не
 * конструктор: в момент создания стора ещё неизвестно, кто пользователь.
 *
 * Ошибки опроса не показываются: колокольчик — не главное на странице, и
 * красная плашка из-за того, что сервер на секунду не ответил, только
 * мешала бы. Следующий опрос попробует снова.
 */
export class NotificationsStore {
  items: NotificationDto[] = []
  unreadCount = 0

  /**
   * Опрос включён. Отдельный флаг, а не проверка таймера: пока идёт загрузка,
   * таймера ещё нет, и без флага выход пользователя посреди загрузки не
   * остановил бы следующий опрос.
   */
  private polling = false
  private timer: ReturnType<typeof setTimeout> | null = null
  private controller: AbortController | null = null

  constructor(
    readonly root: RootStore,
    private readonly service: Services['notifications'],
  ) {
    makeAutoObservable<this, 'service' | 'polling' | 'timer' | 'controller'>(this, {
      root: false,
      service: false,
      polling: false,
      timer: false,
      controller: false,
    })
  }

  get hasUnread(): boolean {
    return this.unreadCount > 0
  }

  /** Начать опрос. Повторный вызов ничего не делает. */
  start(): void {
    if (this.polling) return
    this.polling = true
    void this.poll()
  }

  /** Остановить опрос и забыть уведомления — пользователь вышел. */
  stop(): void {
    this.polling = false
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
    this.controller?.abort()
    this.controller = null
    this.items = []
    this.unreadCount = 0
  }

  async load(): Promise<void> {
    this.controller?.abort()
    const controller = new AbortController()
    this.controller = controller

    try {
      const list = await this.service.list(controller.signal)
      runInAction(() => {
        // Ответ устарел: пока он шёл, пользователь вышел или начат новый запрос.
        // Без этой проверки уведомления прошлого пользователя вернулись бы на экран.
        if (this.controller !== controller) return
        this.items = list.items
        this.unreadCount = list.unreadCount
      })
    } catch (error) {
      if (isAbortError(error)) return
      // Молча: следующий опрос попробует снова (см. комментарий к классу).
    }
  }

  /**
   * Отметить прочитанным. Сначала меняем на экране, потом говорим серверу:
   * отметка не критична, и ждать ответа, чтобы погасить точку, незачем.
   */
  async markRead(id: string): Promise<void> {
    const item = this.items.find((notification) => notification.id === id)
    if (!item || item.readAt) return

    item.readAt = new Date().toISOString()
    this.unreadCount = Math.max(0, this.unreadCount - 1)

    try {
      await this.service.markRead(id)
    } catch {
      // Не страшно: при следующем опросе точка вернётся, и можно отметить снова.
    }
  }

  async markAllRead(): Promise<void> {
    const now = new Date().toISOString()
    this.items.forEach((item) => {
      item.readAt ??= now
    })
    this.unreadCount = 0

    try {
      await this.service.markAllRead()
    } catch {
      // См. markRead.
    }
  }

  private async poll(): Promise<void> {
    await this.load()
    // Пока грузили, пользователь мог выйти — тогда следующего опроса нет.
    if (!this.polling) return
    this.timer = setTimeout(() => void this.poll(), NOTIFICATIONS_POLL_INTERVAL_MS)
  }
}
