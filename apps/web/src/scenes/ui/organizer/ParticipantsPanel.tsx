import {
  Alert,
  Button,
  Card,
  Checkbox,
  Collapse,
  Empty,
  Popconfirm,
  Skeleton,
  Tag,
  Typography,
} from 'antd'
import { observer } from 'mobx-react-lite'
import { useTranslation } from 'react-i18next'
import type { EventBookingDto } from '@tennis/shared'
import { ErrorState } from '@/components/ErrorState'
import { useErrorText } from '@/hooks/useErrorText'
import { useStore } from '@/hooks/useStore'
import { formatMoney } from '@/utils/format'
import { BookingStatusTag } from '../bookings/BookingStatusTag'

interface ParticipantsPanelProps {
  /** Можно ли ещё отменять записи: событие опубликовано и не началось. */
  canCancel: boolean
}

/**
 * Записавшиеся на событие — то, с чем организатор работает в день игры:
 * кому позвонить, с кого взять деньги, кого отметить.
 */
export const ParticipantsPanel = observer(({ canCancel }: ParticipantsPanelProps) => {
  const { eventParticipants: store, eventEditor } = useStore()
  const { t, i18n } = useTranslation()
  const errorText = useErrorText()
  const event = eventEditor.event

  if (store.status === 'error' && store.error) {
    return (
      <ErrorState
        message={errorText(store.error)}
        action={{
          label: t('common.retry'),
          onClick: () => (store.eventId ? void store.load(store.eventId) : undefined),
        }}
      />
    )
  }

  const money = (kopecks: number) => formatMoney(kopecks, i18n.language)
  const { dueKopecks, receivedKopecks } = store.onsiteTotals

  /** Что показать про деньги в строке игрока. */
  const paymentCell = (booking: EventBookingDto) => {
    if (booking.status !== 'paid') return null
    if (booking.priceKopecks === 0) return <Tag>{t('organizer.free')}</Tag>
    if (booking.paidOnline) return <Tag color="green">{t('organizer.paidOnline')}</Tag>
    return (
      <Checkbox
        checked={booking.onsitePaidAt !== null}
        disabled={store.isPending(booking.id)}
        onChange={(e) => void store.setOnsitePaid(booking.id, e.target.checked)}
      >
        {t('organizer.onsitePaid')} · {money(booking.priceKopecks)}
      </Checkbox>
    )
  }

  const row = (booking: EventBookingDto) => (
    <li key={booking.id} className="flex flex-col gap-1 border-b border-black/5 py-3 last:border-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Typography.Text strong className="min-w-0 truncate">
          {booking.user.displayName}
          <Typography.Text type="secondary" className="ml-2 font-normal">
            {t(`levels.${booking.user.level}`)}
          </Typography.Text>
        </Typography.Text>
        {booking.status === 'waitlisted' && booking.waitlistPosition !== null ? (
          <Tag color="blue">
            {t('organizer.waitlistPosition', { position: String(booking.waitlistPosition) })}
          </Tag>
        ) : (
          <BookingStatusTag status={booking.status} />
        )}
      </div>
      {booking.contactPhone ? (
        <a href={`tel:${booking.contactPhone}`} className="w-fit">
          {booking.contactPhone}
        </a>
      ) : (
        <Typography.Text type="secondary">{t('organizer.noPhone')}</Typography.Text>
      )}
      {booking.notes ? <Typography.Text italic>{booking.notes}</Typography.Text> : null}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {paymentCell(booking)}
        {canCancel ? (
          <Popconfirm
            title={t('organizer.cancelBookingConfirm')}
            description={t('organizer.cancelBookingHint')}
            okText={t('organizer.cancelBookingYes')}
            cancelText={t('organizer.cancelBookingNo')}
            okButtonProps={{ danger: true }}
            onConfirm={() => store.cancelBooking(booking.id)}
          >
            <Button size="small" danger type="text" loading={store.isPending(booking.id)}>
              {t('organizer.cancelBooking')}
            </Button>
          </Popconfirm>
        ) : null}
      </div>
    </li>
  )

  const loading = store.status === 'loading' && store.items.length === 0

  return (
    <Card
      title={
        event
          ? `${t('organizer.participants')} · ${event.takenSeats}/${event.maxPlayers}`
          : t('organizer.participants')
      }
    >
      {store.actionError ? (
        <Alert
          type="error"
          showIcon
          closable
          className="!mb-3"
          title={errorText(store.actionError)}
          onClose={() => store.resetActionError()}
        />
      ) : null}

      {dueKopecks > 0 || receivedKopecks > 0 ? (
        <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1">
          <Typography.Text strong>
            {t('organizer.onsiteDue', { amount: money(dueKopecks) })}
          </Typography.Text>
          <Typography.Text type="secondary">
            {t('organizer.onsiteReceived', { amount: money(receivedKopecks) })}
          </Typography.Text>
        </div>
      ) : null}

      {loading ? <Skeleton active paragraph={{ rows: 4 }} /> : null}

      {!loading && store.players.length === 0 ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('organizer.noParticipants')} />
      ) : null}

      <ul className="m-0 list-none p-0">{store.players.map(row)}</ul>

      {store.waitlist.length > 0 ? (
        <>
          <Typography.Title level={5} className="!mt-4">
            {t('organizer.waitlist')}
          </Typography.Title>
          <ul className="m-0 list-none p-0">{store.waitlist.map(row)}</ul>
        </>
      ) : null}

      {store.released.length > 0 ? (
        <Collapse
          ghost
          className="!mt-2"
          items={[
            {
              key: 'released',
              label: `${t('organizer.released')} · ${store.released.length}`,
              children: (
                <ul className="m-0 list-none p-0">
                  {store.released.map((booking) => (
                    <li key={booking.id} className="flex items-center justify-between gap-2 py-1">
                      <Typography.Text>{booking.user.displayName}</Typography.Text>
                      <BookingStatusTag status={booking.status} />
                    </li>
                  ))}
                </ul>
              ),
            },
          ]}
        />
      ) : null}
    </Card>
  )
})
