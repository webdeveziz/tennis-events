import type { EventListItem, Paginated } from '@tennis/shared'
import { ServiceCore } from '../core/ServiceCore'
import type { EventListQuery } from './dto/EventListQuery'

/** Каталог событий. */
export class EventsService extends ServiceCore {
  list(query: EventListQuery, signal?: AbortSignal): Promise<Paginated<EventListItem>> {
    return this.get<Paginated<EventListItem>>('/events', { ...query }, signal)
  }
}
