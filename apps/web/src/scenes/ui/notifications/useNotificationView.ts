import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import type { NotificationDto } from '@tennis/shared'
import { formatDateTime, formatMoney } from '@/utils/format'

export interface NotificationView {
  text: string
  /** Куда ведёт клик: на бронь, а если брони нет — на событие. */
  link: string
}

/**
 * Уведомление → текст на языке пользователя и ссылка.
 *
 * Сервер хранит только тип и данные, а не готовую фразу: поэтому одно и то
 * же уведомление читается по-русски и по-английски, а время — в часовом
 * поясе браузера.
 */
export const useNotificationView = () => {
  const { t, i18n } = useTranslation()

  return useCallback(
    (notification: NotificationDto): NotificationView => {
      const { data } = notification
      const values = {
        event: data.eventTitle ?? '',
        time: data.paymentDueAt ? formatDateTime(data.paymentDueAt, i18n.language) : '',
        amount:
          data.amountKopecks !== undefined ? formatMoney(data.amountKopecks, i18n.language) : '',
      }

      const text =
        notification.type === 'seat_offered' && data.confirmed
          ? t('notifications.seat_offered_confirmed', values)
          : t(`notifications.${notification.type}`, values)

      // После истёкшего срока бронь уже отменена — полезнее событие, чтобы записаться снова.
      const toEvent = notification.type === 'payment_expired' || !data.bookingId
      const link = toEvent
        ? data.eventId
          ? `/events/${data.eventId}`
          : '/'
        : `/bookings/${data.bookingId}`

      return { text, link }
    },
    [t, i18n.language],
  )
}
