import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { NotificationList } from '@tennis/shared'
import { NOTIFICATIONS_POLL_INTERVAL_MS } from '@/config/constants'
import type { Services } from '@/services'
import type { RootStore } from '../RootStore'
import { NotificationsStore } from '../NotificationsStore'

const list = (unread: number): NotificationList => ({
  items: [
    {
      id: 'n1',
      type: 'seat_offered',
      data: { eventTitle: 'Американка' },
      createdAt: '2026-12-10T10:00:00.000Z',
      readAt: null,
    },
  ],
  unreadCount: unread,
})

const setup = () => {
  const service = {
    list: vi.fn().mockResolvedValue(list(3)),
    markRead: vi.fn().mockResolvedValue(undefined),
    markAllRead: vi.fn().mockResolvedValue(undefined),
  }
  const store = new NotificationsStore(
    {} as RootStore,
    service as unknown as Services['notifications'],
  )
  return { service, store }
}

/** Дать доработать промисам, не двигая часы. */
const flush = () => vi.advanceTimersByTimeAsync(0)

describe('NotificationsStore', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('опрашивает сервер сразу и потом по интервалу', async () => {
    const { service, store } = setup()
    store.start()
    await flush()
    expect(service.list).toHaveBeenCalledTimes(1)
    expect(store.unreadCount).toBe(3)

    await vi.advanceTimersByTimeAsync(NOTIFICATIONS_POLL_INTERVAL_MS)
    expect(service.list).toHaveBeenCalledTimes(2)
  })

  it('повторный start не запускает второй опрос', async () => {
    const { service, store } = setup()
    store.start()
    store.start()
    await flush()
    expect(service.list).toHaveBeenCalledTimes(1)
  })

  it('выход посреди загрузки останавливает опрос насовсем', async () => {
    const { service, store } = setup()
    let resolve!: (value: NotificationList) => void
    service.list.mockReturnValueOnce(new Promise((r) => (resolve = r)))

    store.start()
    store.stop()
    resolve(list(1))
    await vi.advanceTimersByTimeAsync(NOTIFICATIONS_POLL_INTERVAL_MS * 3)

    expect(service.list).toHaveBeenCalledTimes(1)
    expect(store.items).toEqual([])
    expect(store.unreadCount).toBe(0)
  })

  it('отметка прочитанного гасит точку сразу, не дожидаясь сервера', async () => {
    const { service, store } = setup()
    store.start()
    await flush()

    void store.markRead('n1')
    expect(store.unreadCount).toBe(2)
    expect(store.items[0]!.readAt).not.toBeNull()
    expect(service.markRead).toHaveBeenCalledWith('n1')
  })

  it('уже прочитанное повторно не отмечается', async () => {
    const { service, store } = setup()
    store.start()
    await flush()
    await store.markRead('n1')
    await store.markRead('n1')
    expect(service.markRead).toHaveBeenCalledTimes(1)
  })

  it('«прочитать все» обнуляет счётчик', async () => {
    const { store } = setup()
    store.start()
    await flush()
    await store.markAllRead()
    expect(store.unreadCount).toBe(0)
    expect(store.hasUnread).toBe(false)
  })
})
