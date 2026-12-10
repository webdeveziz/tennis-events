import type { EventDetail, EventListItem, Paginated } from '@tennis/shared'
import { ServiceCore } from '../core/ServiceCore'
import type { EventListQuery } from './dto/EventListQuery'

/** Каталог событий и карточка события. */
export class EventsService extends ServiceCore {
  list(query: EventListQuery, signal?: AbortSignal): Promise<Paginated<EventListItem>> {
    return this.get<Paginated<EventListItem>>('/events', { ...query }, signal)
  }

  /** С токеном сервер заполнит `viewerBooking` — бронь текущего пользователя. */
  getById(id: string, signal?: AbortSignal): Promise<EventDetail> {
    return this.get<EventDetail>(`/events/${encodeURIComponent(id)}`, undefined, signal)
  }
}
