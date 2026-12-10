import { useEffect } from 'react'
import { Button, Card, Empty, Pagination, Skeleton, Typography } from 'antd'
import { observer } from 'mobx-react-lite'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { ErrorState } from '@/components/ErrorState'
import { useErrorText } from '@/hooks/useErrorText'
import { useStore } from '@/hooks/useStore'
import { formatDateTime } from '@/utils/format'
import { BookingStatusTag } from './BookingStatusTag'

/** Все брони текущего пользователя, свежие сверху. */
export const MyBookingsPage = observer(() => {
  const { bookings } = useStore()
  const { t, i18n } = useTranslation()
  const errorText = useErrorText()
  const navigate = useNavigate()

  useEffect(() => {
    void bookings.load()
    return () => bookings.cancel()
  }, [bookings])

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <Typography.Title level={2} className="!mb-0">
        {t('myBookings.title')}
      </Typography.Title>

      {bookings.status === 'error' && bookings.error ? (
        <ErrorState
          message={errorText(bookings.error)}
          action={{ label: t('common.retry'), onClick: () => void bookings.load() }}
        />
      ) : null}

      {bookings.status === 'loading' && bookings.items.length === 0 ? (
        <Skeleton active paragraph={{ rows: 6 }} />
      ) : null}

      {bookings.isEmpty ? (
        <Empty description={t('myBookings.empty')}>
          <Button type="primary" onClick={() => void navigate('/')}>
            {t('myBookings.toCatalog')}
          </Button>
        </Empty>
      ) : null}

      {bookings.status !== 'error' && bookings.items.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {bookings.items.map((booking) => (
            <li key={booking.id}>
              <Link to={`/bookings/${booking.id}`} className="block">
                <Card hoverable size="small">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <Typography.Text strong className="block truncate">
                        {booking.event.title}
                      </Typography.Text>
                      <Typography.Text type="secondary">
                        {formatDateTime(booking.event.startsAt, i18n.language)} ·{' '}
                        {booking.event.venue.name}
                      </Typography.Text>
                    </div>
                    <BookingStatusTag status={booking.status} />
                  </div>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}

      {bookings.total > bookings.pageSize ? (
        <Pagination
          className="self-center"
          current={bookings.page}
          pageSize={bookings.pageSize}
          total={bookings.total}
          showSizeChanger={false}
          onChange={(page) => bookings.setPage(page)}
        />
      ) : null}
    </div>
  )
})
