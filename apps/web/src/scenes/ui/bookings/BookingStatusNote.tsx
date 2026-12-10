import { Alert } from 'antd'
import { observer } from 'mobx-react-lite'
import { useTranslation } from 'react-i18next'
import { useStore } from '@/hooks/useStore'

/**
 * Пояснение к состоянию брони: что произошло и что делать дальше.
 * Порядок проверок важен — более конкретная ситуация идёт раньше общей.
 */
export const BookingStatusNote = observer(() => {
  const { bookingDetails } = useStore()
  const { t } = useTranslation()

  const booking = bookingDetails.booking
  if (!booking) return null

  if (bookingDetails.pollingExhausted) {
    return (
      <Alert
        type="warning"
        showIcon
        title={t('booking.exhausted')}
        description={t('booking.exhaustedHint')}
      />
    )
  }

  if (bookingDetails.refundInProgress) {
    return <Alert type="info" showIcon title={t('booking.refundInProgress')} />
  }

  switch (booking.status) {
    case 'paid':
      return <Alert type="success" showIcon title={t('booking.paid')} />
    case 'waitlisted':
      return (
        <Alert
          type="info"
          showIcon
          title={t('booking.waitlistPosition', {
            position: String(booking.waitlistPosition ?? '—'),
          })}
        />
      )
    case 'refunded':
      return <Alert type="info" showIcon title={t('booking.refunded')} />
    case 'cancelled':
      return <Alert type="info" showIcon title={t('booking.cancelled')} />
    case 'pending':
      return booking.payment?.status === 'failed' ? (
        <Alert type="error" showIcon title={t('booking.paymentFailed')} />
      ) : (
        <Alert type="warning" showIcon title={t('booking.pendingHint')} />
      )
  }
})
