import { makeAutoObservable, runInAction } from 'mobx'
import type { EventBookingDto } from '@tennis/shared'
import { RELEASED_STATUSES } from '@tennis/shared'
import type { Services } from '@/services'
import { ApiRequestError, isAbortError } from '@/services'
import type { RootStore } from './RootStore'
import type { LoadStatus } from './types'

/**
 * Записавшиеся на событие — для организатора: контакты, отметка оплаты на
 * месте, отмена брони.
 */
export class EventParticipantsStore {
  eventId: string | null = null
  items: EventBookingDto[] = []
  status: LoadStatus = 'idle'
  error: ApiRequestError | null = null

  /** Брони, по которым сейчас идёт действие: кнопка в строке ждёт, остальные — нет. */
  pendingIds = new Set<string>()
  actionError: ApiRequestError | null = null

  private controller: AbortController | null = null

  constructor(
    readonly root: RootStore,
    private readonly service: Services['bookings'],
  ) {
    makeAutoObservable<this, 'service' | 'controller'>(this, {
      root: false,
      service: false,
      controller: false,
    })
  }

  /** Те, у кого есть место: закреплённое или ждущее оплаты. */
  get players(): EventBookingDto[] {
    return this.items.filter((b) => b.status === 'paid' || b.status === 'pending')
  }

  /** Очередь ожидания — по порядку. */
  get waitlist(): EventBookingDto[] {
    return this.items
      .filter((b) => b.status === 'waitlisted')
      .sort((a, b) => (a.waitlistPosition ?? 0) - (b.waitlistPosition ?? 0))
  }

  /** Отменившие и получившие возврат — история, свёрнута по умолчанию. */
  get released(): EventBookingDto[] {
    return this.items.filter((b) => RELEASED_STATUSES.includes(b.status))
  }

  /** Сколько денег ещё взять на месте и сколько уже взято — подсказка администратору. */
  get onsiteTotals(): { dueKopecks: number; receivedKopecks: number } {
    let dueKopecks = 0
    let receivedKopecks = 0
    for (const booking of this.items) {
      if (booking.status !== 'paid' || booking.paidOnline) continue
      if (booking.onsitePaidAt) receivedKopecks += booking.priceKopecks
      else dueKopecks += booking.priceKopecks
    }
    return { dueKopecks, receivedKopecks }
  }

  isPending(id: string): boolean {
    return this.pendingIds.has(id)
  }

  async load(eventId: string): Promise<void> {
    if (this.eventId !== eventId) {
      this.eventId = eventId
      this.items = []
    }
    this.controller?.abort()
    const controller = new AbortController()
    this.controller = controller

    this.status = 'loading'
    this.error = null

    try {
      const items = await this.service.listForEvent(eventId, controller.signal)
      runInAction(() => {
        this.items = items
        this.status = 'ready'
      })
    } catch (error) {
      if (isAbortError(error)) return
      runInAction(() => {
        this.error = ApiRequestError.from(error)
        this.status = 'error'
      })
    }
  }

  /** Отметить «деньги получены на месте» или снять отметку. */
  async setOnsitePaid(id: string, received: boolean): Promise<void> {
    await this.run(id, async () => {
      const updated = await this.service.markOnsitePayment(id, { received })
      runInAction(() => {
        this.items = this.items.map((b) => (b.id === id ? updated : b))
      })
    })
  }

  /**
   * Отменить бронь игрока. Освободившееся место сервер сразу отдаёт первому
   * в очереди, поэтому список перечитывается целиком, а вместе с ним и
   * событие — у него поменялись занятые места.
   */
  async cancelBooking(id: string): Promise<void> {
    await this.run(id, async () => {
      await this.service.cancel(id, {})
      if (this.eventId) await this.load(this.eventId)
      await this.root.eventEditor.reload()
    })
  }

  resetActionError(): void {
    this.actionError = null
  }

  cancel(): void {
    this.controller?.abort()
    this.controller = null
  }

  private async run(id: string, action: () => Promise<void>): Promise<void> {
    this.pendingIds.add(id)
    this.actionError = null
    try {
      await action()
    } catch (error) {
      runInAction(() => {
        this.actionError = ApiRequestError.from(error)
      })
    } finally {
      runInAction(() => {
        this.pendingIds.delete(id)
      })
    }
  }
}
