import { Alert } from 'antd'
import { observer } from 'mobx-react-lite'
import { useTranslation } from 'react-i18next'
import { EVENT_COMPLETED_REASON, PAYMENT_EXPIRED_REASON } from '@tennis/shared'
import { useStore } from '@/hooks/useStore'
import { formatDateTime, formatMoney } from '@/utils/format'

/**
 * Пояснение к состоянию брони: что произошло и что делать дальше.
 * Порядок проверок важен — более конкретная ситуация идёт раньше общей.
 */
export const BookingStatusNote = observer(() => {
  const { bookingDetails } = useStore()
  const { t, i18n } = useTranslation()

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
      // При оплате на месте сайт денег не видел — напоминаем, сколько отдать администратору.
      if (booking.event.paymentMode === 'onsite' && booking.priceKopecks > 0) {
        return (
          <Alert
            type="success"
            showIcon
            title={t('booking.paidOnsite', {
              amount: formatMoney(booking.priceKopecks, i18n.language),
            })}
          />
        )
      }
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
      // Эти отмены сделала система, а не человек, — объясняем, что произошло.
      if (booking.cancelledReason === PAYMENT_EXPIRED_REASON) {
        return <Alert type="warning" showIcon title={t('booking.expired')} />
      }
      if (booking.cancelledReason === EVENT_COMPLETED_REASON) {
        return <Alert type="info" showIcon title={t('booking.eventCompleted')} />
      }
      return <Alert type="info" showIcon title={t('booking.cancelled')} />
    case 'pending':
      if (booking.payment?.status === 'failed') {
        return <Alert type="error" showIcon title={t('booking.paymentFailed')} />
      }
      if (bookingDetails.isPaymentOverdue) {
        return <Alert type="warning" showIcon title={t('booking.expired')} />
      }
      return (
        <Alert
          type="warning"
          showIcon
          title={
            booking.paymentDueAt
              ? t('booking.pendingUntil', {
                  time: formatDateTime(booking.paymentDueAt, i18n.language),
                })
              : t('booking.pendingHint')
          }
        />
      )
  }
})
