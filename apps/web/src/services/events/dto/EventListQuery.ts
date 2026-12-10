import type { EventFilters } from '@tennis/shared'

/**
 * Параметры списка событий так, как их отправляет клиент.
 *
 * `EventFilters` из shared — это результат разбора на сервере: там у
 * page, perPage и sort уже проставлены значения по умолчанию, поэтому они
 * обязательные. Клиенту же можно их не слать — отсюда Partial.
 */
export type EventListQuery = Partial<EventFilters>
