import { useEffect } from 'react'
import { Alert, Button, Card, Popconfirm, Skeleton, Spin, Typography } from 'antd'
import { observer } from 'mobx-react-lite'
import { useTranslation } from 'react-i18next'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ErrorState } from '@/components/ErrorState'
import { useErrorText } from '@/hooks/useErrorText'
import { useManagers } from '@/hooks/useManagers'
import { useStore } from '@/hooks/useStore'
import { formatDateTime } from '@/utils/format'
import { PriceBreakdown } from '../payment/PriceBreakdown'
import { BookingStatusTag } from './BookingStatusTag'
import { BookingStatusNote } from './BookingStatusNote'

/**
 * Экран брони. Сюда же платёжный провайдер возвращает пользователя после
 * оплаты — с пометкой `?from=payment`, и тогда экран ждёт подтверждения.
 */
export const BookingPage = observer(() => {
  const { id = '' } = useParams()
  const [searchParams] = useSearchParams()
  const fromPayment = searchParams.get('from') === 'payment'

  const { bookingDetails } = useStore()
  const { bookingFlow } = useManagers()
  const { t, i18n } = useTranslation()
  const errorText = useErrorText()

  useEffect(() => {
    void bookingDetails.load(id, fromPayment)
    return () => bookingDetails.cancel()
  }, [id, fromPayment, bookingDetails])

  const booking = bookingDetails.booking

  if (bookingDetails.status === 'error' && bookingDetails.error && !booking) {
    return (
      <ErrorState
        message={errorText(bookingDetails.error)}
        action={{ label: t('common.retry'), onClick: () => void bookingDetails.load(id) }}
      />
    )
  }

  if (!booking) return <Skeleton active paragraph={{ rows: 6 }} />

  const paidOrRefundable = booking.status === 'paid' && booking.payment?.status === 'succeeded'

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <Link to={`/events/${booking.event.id}`}>← {t('booking.toEvent')}</Link>

      <Card>
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <Typography.Text type="secondary">{t('booking.title')}</Typography.Text>
              <Typography.Title level={3} className="!mt-0 !mb-1">
                {booking.event.title}
              </Typography.Title>
              <Typography.Text type="secondary">
                {formatDateTime(booking.event.startsAt, i18n.language)} · {booking.event.venue.name}
              </Typography.Text>
            </div>
            <BookingStatusTag status={booking.status} />
          </div>

          {bookingDetails.polling ? (
            <Alert
              type="info"
              showIcon
              icon={<Spin size="small" />}
              title={t('booking.awaiting')}
              description={t('booking.awaitingHint')}
            />
          ) : (
            <BookingStatusNote />
          )}

          {booking.payment ? (
            <section className="flex flex-col gap-2">
              <Typography.Text strong>
                {t('booking.payment')}: {t(`paymentMethods.${booking.payment.method}`)} ·{' '}
                {t(`paymentStatus.${booking.payment.status}`)}
              </Typography.Text>
              <PriceBreakdown breakdown={booking.payment.breakdown} />
            </section>
          ) : null}

          {bookingDetails.cancelError ? (
            <Alert type="error" showIcon title={errorText(bookingDetails.cancelError)} />
          ) : null}

          <div className="flex flex-wrap gap-2">
            {bookingDetails.canPay && !bookingDetails.polling ? (
              <Button type="primary" onClick={() => bookingFlow.openPayment(booking.id)}>
                {t('booking.pay')}
              </Button>
            ) : null}

            {bookingDetails.pollingExhausted ? (
              <Button onClick={() => void bookingDetails.recheck()}>{t('booking.recheck')}</Button>
            ) : null}

            {bookingDetails.canCancel ? (
              <Popconfirm
                title={t('booking.cancelConfirm')}
                description={paidOrRefundable ? t('booking.cancelConfirmPaid') : undefined}
                okText={t('booking.cancelYes')}
                cancelText={t('booking.cancelNo')}
                okButtonProps={{ danger: true }}
                onConfirm={() => bookingDetails.cancelBooking()}
              >
                <Button danger loading={bookingDetails.cancelPending}>
                  {t('booking.cancel')}
                </Button>
              </Popconfirm>
            ) : null}
          </div>
        </div>
      </Card>
    </div>
  )
})
