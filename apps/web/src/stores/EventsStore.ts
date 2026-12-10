import { makeAutoObservable, runInAction } from 'mobx'
import type { EventFormat, EventListItem, PlayerLevel } from '@tennis/shared'
import { CATALOG_PAGE_SIZE } from '@/config/constants'
import type { Services } from '@/services'
import { ApiRequestError, isAbortError } from '@/services'
import type { RootStore } from './RootStore'

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error'

/** Фильтры каталога, которые сейчас умеет экран. */
export interface CatalogFilters {
  level: PlayerLevel | undefined
  format: EventFormat | undefined
}

/**
 * Каталог событий: фильтры, страница, результат.
 *
 * Любая смена фильтра или страницы сама перезапрашивает список. Если
 * пользователь быстро щёлкает фильтры, предыдущий запрос отменяется:
 * иначе медленный старый ответ мог бы прийти последним и затереть
 * свежий — и на экране оказались бы события не по выбранному фильтру.
 */
export class EventsStore {
  items: EventListItem[] = []
  total = 0
  page = 1
  filters: CatalogFilters = { level: undefined, format: undefined }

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
    return CATALOG_PAGE_SIZE
  }

  get isEmpty(): boolean {
    return this.status === 'ready' && this.items.length === 0
  }

  get isLoading(): boolean {
    return this.status === 'loading'
  }

  setFilter<K extends keyof CatalogFilters>(key: K, value: CatalogFilters[K]): void {
    this.filters = { ...this.filters, [key]: value }
    // Новый фильтр — новый список: оставаться на пятой странице бессмысленно.
    this.page = 1
    void this.load()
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
      const result = await this.service.list(
        {
          ...this.filters,
          page: this.page,
          perPage: CATALOG_PAGE_SIZE,
          // Каталог показывает только предстоящее.
          from: new Date().toISOString(),
        },
        controller.signal,
      )

      runInAction(() => {
        this.items = result.items
        this.total = result.total
        this.status = 'ready'
      })
    } catch (error) {
      // Отменённый запрос заменён более свежим — его результат никому не нужен.
      if (isAbortError(error)) return

      runInAction(() => {
        this.error = error instanceof ApiRequestError ? error : ApiRequestError.network()
        this.status = 'error'
      })
    }
  }

  /** Вызывается при уходе с экрана: незавершённый запрос больше не нужен. */
  cancel(): void {
    this.controller?.abort()
    this.controller = null
  }
}
