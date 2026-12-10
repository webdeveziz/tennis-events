import type { BookingDto, CancelBookingInput, CreateBookingInput, Paginated } from '@tennis/shared'
import { ServiceCore } from '../core/ServiceCore'
import type { BookingListQuery } from './dto/BookingListQuery'

/** Брони текущего пользователя. */
export class BookingsService extends ServiceCore {
  /**
   * Записаться. Статус брони выбирает сервер: `pending` (место есть, нужно
   * оплатить), `paid` (событие бесплатное) или `waitlisted` (мест нет).
   */
  create(input: CreateBookingInput): Promise<BookingDto> {
    return this.post<BookingDto>('/bookings', input)
  }

  getById(id: string, signal?: AbortSignal): Promise<BookingDto> {
    return this.get<BookingDto>(`/bookings/${encodeURIComponent(id)}`, undefined, signal)
  }

  listMine(query: BookingListQuery, signal?: AbortSignal): Promise<Paginated<BookingDto>> {
    return this.get<Paginated<BookingDto>>('/bookings/mine', { ...query }, signal)
  }

  cancel(id: string, input: CancelBookingInput): Promise<BookingDto> {
    return this.post<BookingDto>(`/bookings/${encodeURIComponent(id)}/cancel`, input)
  }
}
