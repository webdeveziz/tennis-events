import { makeAutoObservable, runInAction } from 'mobx'
import type { EventDetail } from '@tennis/shared'
import { RELEASED_STATUSES } from '@tennis/shared'
import type { Services } from '@/services'
import { ApiRequestError, isAbortError } from '@/services'
import type { RootStore } from './RootStore'
import type { LoadStatus } from './types'

/** Карточка одного события. */
export class EventDetailsStore {
  event: EventDetail | null = null
  status: LoadStatus = 'idle'
  error: ApiRequestError | null = null

  private controller: AbortController | null = null

  constructor(
    readonly root: RootStore,
    private readonly service: Services['events'],
  ) {
    makeAutoObservable<this, 'service' | 'controller'>(this, {
      root: false,
      service: false,
      controller: false,
    })
  }

  get isFull(): boolean {
    return this.event !== null && this.event.takenSeats >= this.event.maxPlayers
  }

  /**
   * Открыта ли запись прямо сейчас. Это подсказка интерфейсу, а не
   * защита: окончательно решает сервер, и если между загрузкой страницы и
   * нажатием событие началось, он ответит 409.
   */
  get isOpenForBooking(): boolean {
    if (!this.event) return false
    return this.event.status === 'published' && new Date(this.event.startsAt).getTime() > Date.now()
  }

  /**
   * Действующая бронь текущего пользователя. Отменённая или возвращённая —
   * всё равно что никакой: можно записаться снова.
   */
  get activeViewerBooking(): EventDetail['viewerBooking'] {
    const booking = this.event?.viewerBooking ?? null
    if (!booking || RELEASED_STATUSES.includes(booking.status)) return null
    return booking
  }

  /**
   * Загрузить событие. При переходе на другое событие старое сразу
   * убирается с экрана, чтобы не мелькнула чужая карточка.
   */
  async load(id: string): Promise<void> {
    if (this.event?.id !== id) this.event = null
    await this.fetch(id)
  }

  /** Перечитать текущее событие — например, после записи: изменились места и бронь. */
  async reload(): Promise<void> {
    if (this.event) await this.fetch(this.event.id)
  }

  cancel(): void {
    this.controller?.abort()
    this.controller = null
  }

  private async fetch(id: string): Promise<void> {
    this.controller?.abort()
    const controller = new AbortController()
    this.controller = controller

    this.status = 'loading'
    this.error = null

    try {
      const event = await this.service.getById(id, controller.signal)
      runInAction(() => {
        this.event = event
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
}
