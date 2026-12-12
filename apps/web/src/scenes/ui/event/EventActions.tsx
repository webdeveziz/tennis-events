import { Alert, Button, Typography } from 'antd'
import { observer } from 'mobx-react-lite'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { useErrorText } from '@/hooks/useErrorText'
import { useManagers } from '@/hooks/useManagers'
import { useStore } from '@/hooks/useStore'
import { formatDateTime, formatMoney } from '@/utils/format'

/**
 * Что пользователь может сделать с событием прямо сейчас.
 *
 * Кнопка показывается, только если действие возможно: если запись
 * закрыта, пользователь видит объяснение, а не неактивную кнопку.
 */
export const EventActions = observer(() => {
  const { eventDetails, bookings } = useStore()
  const { bookingFlow } = useManagers()
  const { t, i18n } = useTranslation()
  const errorText = useErrorText()
  const navigate = useNavigate()

  const event = eventDetails.event
  if (!event) return null

  const booking = eventDetails.activeViewerBooking
  const openBooking = booking ? () => void navigate(`/bookings/${booking.id}`) : null

  if (booking && openBooking) {
    const text = {
      pending: booking.paymentDueAt
        ? t('event.bookedPendingUntil', {
            time: formatDateTime(booking.paymentDueAt, i18n.language),
          })
        : t('event.bookedPending'),
      // При оплате на месте «записан» ещё не значит «заплатил» — напоминаем, сколько и кому.
      paid:
        event.paymentMode === 'onsite' && booking.priceKopecks > 0
          ? t('event.bookedPaidOnsite', {
              amount: formatMoney(booking.priceKopecks, i18n.language),
            })
          : t('event.bookedPaid'),
      waitlisted: t('event.bookedWaitlisted'),
    }[booking.status as 'pending' | 'paid' | 'waitlisted']

    return (
      <div className="flex flex-col gap-3">
        <Typography.Text strong>{text}</Typography.Text>
        <div className="flex flex-wrap gap-2">
          {booking.status === 'pending' && eventDetails.isOpenForBooking ? (
            <Button type="primary" onClick={() => bookingFlow.openPayment(booking.id)}>
              {t('event.pay')}
            </Button>
          ) : null}
          <Button onClick={openBooking}>{t('event.openBooking')}</Button>
        </div>
      </div>
    )
  }

  if (!eventDetails.isOpenForBooking) {
    return (
      <Typography.Text type="secondary">
        {t(event.status === 'completed' ? 'event.finished' : 'event.closed')}
      </Typography.Text>
    )
  }

  const label = eventDetails.isFull
    ? t('event.joinWaitlist')
    : event.priceKopecks === 0
      ? t('event.joinFree')
      : t('event.join')

  return (
    <div className="flex flex-col gap-3">
      <Button
        type="primary"
        size="large"
        loading={bookings.createPending}
        onClick={() => void bookingFlow.join(event.id)}
      >
        {label}
      </Button>
      {bookings.createError ? (
        <Alert type="error" showIcon title={errorText(bookings.createError)} />
      ) : null}
    </div>
  )
})
