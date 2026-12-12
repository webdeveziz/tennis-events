import type { Booking, Event, User } from '@prisma/client'
import type { EventDetail, EventListItem } from '@tennis/shared'
import { SEAT_HOLDING_STATUSES } from '@tennis/shared'
import { env } from '../../../config/env.js'
import { toPublicUser } from '../../auth/dto/auth.dto.js'
import { bookingBasePrice } from '../../bookings/bookingPrice.js'

/**
 * Отображение события из базы в ответ API.
 *
 * Отдельно стоит объяснить `takenSeats`.
 *
 * В таблице событий НЕТ поля «занято мест». Это сделано намеренно.
 * Счётчик пришлось бы увеличивать при записи и уменьшать при отмене,
 * возврате, истечении брони — и рано или поздно одна из этих веток
 * отработала бы не до конца. Расходящийся счётчик в системе, где люди
 * платят деньги за место, — это худший вид бага: он тихий.
 *
 * Поэтому занятые места ВСЕГДА считаются по броням. Prisma умеет
 * посчитать связанные записи прямо в запросе (`_count` с фильтром),
 * так что дополнительного похода в базу это не стоит.
 */

/** Строка события вместе с тем, что нужно для списка. */
export type EventWithCount = Event & {
  organizer: User
  _count: { bookings: number }
}

/** Строка события вместе с тем, что нужно для карточки. */
export type EventWithParticipants = EventWithCount & {
  bookings: Array<Booking & { user: User }>
}

export const toEventListItem = (event: EventWithCount): EventListItem => ({
  id: event.id,
  title: event.title,
  startsAt: event.startsAt.toISOString(),
  durationMinutes: event.durationMinutes,
  venue: {
    name: event.venueName,
    address: event.venueAddress,
    coordinates: { lat: event.venueLat, lng: event.venueLng },
  },
  priceKopecks: event.priceKopecks,
  maxPlayers: event.maxPlayers,
  takenSeats: event._count.bookings,
  level: event.level,
  format: event.format,
  status: event.status,
  coverUrl: event.coverUrl,
  paymentMode: env.PAYMENT_MODE,
})

/**
 * Карточка события. `viewerId` — тот, кто смотрит: по нему заполняется
 * `viewerBooking`, чтобы интерфейс показал «вы уже записаны» вместо
 * кнопки записи. Для гостя это поле всегда null.
 */
export const toEventDetail = (
  event: EventWithParticipants,
  viewerId: string | null,
): EventDetail => {
  const holding = event.bookings.filter((booking) => SEAT_HOLDING_STATUSES.includes(booking.status))

  const viewerBooking = viewerId
    ? event.bookings.find((booking) => booking.userId === viewerId)
    : undefined

  return {
    ...toEventListItem(event),
    description: event.description,
    organizer: toPublicUser(event.organizer),
    /** В списке участников — только те, кто реально занимает место. */
    participants: holding.map((booking) => toPublicUser(booking.user)),
    viewerBooking: viewerBooking
      ? {
          id: viewerBooking.id,
          status: viewerBooking.status,
          paymentDueAt:
            viewerBooking.status === 'pending'
              ? (viewerBooking.paymentDueAt?.toISOString() ?? null)
              : null,
          priceKopecks: bookingBasePrice(viewerBooking.priceKopecks, event.priceKopecks),
        }
      : null,
  }
}
