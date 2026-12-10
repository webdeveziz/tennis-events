import { makeAutoObservable, runInAction } from 'mobx'
import type { BookingDto } from '@tennis/shared'
import { BOOKINGS_PAGE_SIZE } from '@/config/constants'
import type { Services } from '@/services'
import { ApiRequestError, isAbortError } from '@/services'
import type { RootStore } from './RootStore'
import type { LoadStatus } from './types'

/**
 * Брони текущего пользователя: список «Мои брони» и запись на событие.
 */
export class BookingsStore {
  items: BookingDto[] = []
  total = 0
  page = 1
  status: LoadStatus = 'idle'
  error: ApiRequestError | null = null

  createPending = false
  createError: ApiRequestError | null = null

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

  get pageSize(): number {
    return BOOKINGS_PAGE_SIZE
  }

  get isEmpty(): boolean {
    return this.status === 'ready' && this.items.length === 0
  }

  setPage(page: number): void {
    this.page = page
    void this.load()
  }

  async load(): Promise<void> {
    this.controller?.abort()
    const controller = new AbortController()
    this.controller = controller

    this.status = 'loading'
    this.error = null

    try {
      const result = await this.service.listMine(
        { page: this.page, perPage: BOOKINGS_PAGE_SIZE },
        controller.signal,
      )
      runInAction(() => {
        this.items = result.items
        this.total = result.total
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

  cancel(): void {
    this.controller?.abort()
    this.controller = null
  }

  /**
   * Записаться на событие. Возвращает бронь или null при ошибке — тогда
   * причина лежит в `createError`.
   */
  async create(eventId: string): Promise<BookingDto | null> {
    this.createPending = true
    this.createError = null

    try {
      const booking = await this.service.create({ eventId })
      return booking
    } catch (error) {
      runInAction(() => {
        this.createError = ApiRequestError.from(error)
      })
      return null
    } finally {
      runInAction(() => {
        this.createPending = false
      })
    }
  }

  resetCreateError(): void {
    this.createError = null
  }
}
