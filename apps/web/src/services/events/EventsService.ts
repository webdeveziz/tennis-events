import type {
  CreateEventInput,
  EventDetail,
  EventListItem,
  Paginated,
  UpdateEventInput,
} from '@tennis/shared'
import { ServiceCore } from '../core/ServiceCore'
import type { EventListQuery } from './dto/EventListQuery'

/** Каталог событий, карточка события и события организатора. */
export class EventsService extends ServiceCore {
  list(query: EventListQuery, signal?: AbortSignal): Promise<Paginated<EventListItem>> {
    return this.get<Paginated<EventListItem>>('/events', { ...query }, signal)
  }

  /** С токеном сервер заполнит `viewerBooking` — бронь текущего пользователя. */
  getById(id: string, signal?: AbortSignal): Promise<EventDetail> {
    return this.get<EventDetail>(`/events/${encodeURIComponent(id)}`, undefined, signal)
  }

  /** Свои события организатора — с черновиками и отменёнными. */
  listMine(query: EventListQuery, signal?: AbortSignal): Promise<Paginated<EventListItem>> {
    return this.get<Paginated<EventListItem>>('/events/mine', { ...query }, signal)
  }

  create(input: CreateEventInput): Promise<EventDetail> {
    return this.post<EventDetail>('/events', input)
  }

  /** Частичная правка: сервер меняет только присланные поля. Так же публикуют и снимают с публикации. */
  update(id: string, input: UpdateEventInput): Promise<EventDetail> {
    return this.patch<EventDetail>(`/events/${encodeURIComponent(id)}`, input)
  }

  /** Отмена события: сервер отменит все брони и вернёт деньги за оплаченные. */
  cancel(id: string): Promise<EventDetail> {
    return this.post<EventDetail>(`/events/${encodeURIComponent(id)}/cancel`)
  }
}
