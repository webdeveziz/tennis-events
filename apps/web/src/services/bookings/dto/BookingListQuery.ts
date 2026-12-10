import type { BookingFilters } from '@tennis/shared'

/**
 * Параметры списка своих броней со стороны клиента: page и perPage
 * необязательны — значения по умолчанию проставит сервер.
 */
export type BookingListQuery = Partial<BookingFilters>
