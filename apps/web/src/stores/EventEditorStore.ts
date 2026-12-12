import { makeAutoObservable, runInAction } from 'mobx'
import type { CreateEventInput, EventDetail, UpdateEventInput } from '@tennis/shared'
import type { Services } from '@/services'
import { ApiRequestError, isAbortError } from '@/services'
import type { RootStore } from './RootStore'
import type { LoadStatus } from './types'

/**
 * Событие в кабинете организатора: создание, правка, публикация, отмена.
 *
 * Отдельно от `EventDetailsStore`: та карточка — для игрока (места, своя
 * бронь), а здесь событие правят, и у правки свои состояния — сохранение,
 * ошибка сохранения с полями.
 */
export class EventEditorStore {
  event: EventDetail | null = null
  status: LoadStatus = 'idle'
  error: ApiRequestError | null = null

  /** Идёт сохранение формы или смена статуса — кнопки ждут. */
  saving = false
  saveError: ApiRequestError | null = null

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

  /**
   * Отменённое и прошедшее событие не правится: сервер всё равно откажет,
   * поэтому форма сразу только для чтения.
   */
  get isEditable(): boolean {
    return (
      this.event !== null && (this.event.status === 'draft' || this.event.status === 'published')
    )
  }

  /**
   * Снять с публикации можно только событие, на которое никто не записан.
   * Это подсказка интерфейсу: занятые места видны в событии, но очередь
   * ожидания — нет, и окончательно решает сервер (ответит 409).
   */
  get canUnpublish(): boolean {
    return this.event?.status === 'published' && this.event.takenSeats === 0
  }

  async load(id: string): Promise<void> {
    if (this.event?.id !== id) this.event = null
    this.controller?.abort()
    const controller = new AbortController()
    this.controller = controller

    this.status = 'loading'
    this.error = null
    this.saveError = null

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

  /** Перечитать событие — например, после отмены брони изменились занятые места. */
  async reload(): Promise<void> {
    if (this.event) await this.load(this.event.id)
  }

  /** Новое событие — пустая форма. */
  startNew(): void {
    this.cancel()
    this.event = null
    this.status = 'idle'
    this.error = null
    this.saveError = null
  }

  /** Создать событие. Возвращает его идентификатор или null при ошибке (см. `saveError`). */
  async create(input: CreateEventInput): Promise<string | null> {
    return this.save(() => this.service.create(input))
  }

  /** Сохранить изменённые поля. */
  async update(input: UpdateEventInput): Promise<boolean> {
    const id = this.event?.id
    if (!id) return false
    return (await this.save(() => this.service.update(id, input))) !== null
  }

  publish(): Promise<boolean> {
    return this.update({ status: 'published' })
  }

  unpublish(): Promise<boolean> {
    return this.update({ status: 'draft' })
  }

  /** Отменить событие целиком: сервер отменит брони и вернёт деньги. */
  async cancelEvent(): Promise<boolean> {
    const id = this.event?.id
    if (!id) return false
    return (await this.save(() => this.service.cancel(id))) !== null
  }

  resetSaveError(): void {
    this.saveError = null
  }

  cancel(): void {
    this.controller?.abort()
    this.controller = null
  }

  /** Общее у всех действий: флаг ожидания, ошибка, свежее событие из ответа. */
  private async save(request: () => Promise<EventDetail>): Promise<string | null> {
    this.saving = true
    this.saveError = null

    try {
      const event = await request()
      runInAction(() => {
        this.event = event
        this.status = 'ready'
        this.saving = false
      })
      return event.id
    } catch (error) {
      runInAction(() => {
        this.saveError = ApiRequestError.from(error)
        this.saving = false
      })
      return null
    }
  }
}
