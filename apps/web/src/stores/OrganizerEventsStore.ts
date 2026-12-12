import { makeAutoObservable, runInAction } from 'mobx'
import type { EventListItem } from '@tennis/shared'
import { ORGANIZER_EVENTS_PAGE_SIZE } from '@/config/constants'
import type { Services } from '@/services'
import { ApiRequestError, isAbortError } from '@/services'
import type { RootStore } from './RootStore'
import type { LoadStatus } from './types'

/** «Мои события» организатора — вместе с черновиками и отменёнными. */
export class OrganizerEventsStore {
  items: EventListItem[] = []
  total = 0
  page = 1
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

  get pageSize(): number {
    return ORGANIZER_EVENTS_PAGE_SIZE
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
        { page: this.page, perPage: ORGANIZER_EVENTS_PAGE_SIZE, sort: 'startsAt' },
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
}
