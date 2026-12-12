import { Card, Tag, Typography } from 'antd'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import type { EventListItem } from '@tennis/shared'
import { formatDateTime, formatMoney } from '@/utils/format'

interface EventCardProps {
  event: EventListItem
}

/** Карточка события в каталоге — ведёт на страницу события. */
export const EventCard = ({ event }: EventCardProps) => {
  const { t, i18n } = useTranslation()
  const isFull = event.takenSeats >= event.maxPlayers

  return (
    <Link to={`/events/${event.id}`} className="block h-full">
      <Card hoverable className="h-full">
        <div className="mb-2 flex flex-wrap gap-1">
          <Tag color="green">{t(`levels.${event.level}`)}</Tag>
          <Tag>{t(`formats.${event.format}`)}</Tag>
        </div>

        <Typography.Title level={5} className="!mb-1">
          {event.title}
        </Typography.Title>

        <Typography.Text type="secondary" className="block">
          {formatDateTime(event.startsAt, i18n.language)} · {event.venue.name}
        </Typography.Text>

        <div className="mt-4 flex items-end justify-between gap-2">
          <span>
            <Typography.Text strong className="text-lg">
              {event.priceKopecks === 0
                ? t('catalog.free')
                : formatMoney(event.priceKopecks, i18n.language)}
            </Typography.Text>
            {event.priceKopecks > 0 && event.paymentMode === 'onsite' ? (
              <Typography.Text type="secondary"> · {t('catalog.payOnsite')}</Typography.Text>
            ) : null}
          </span>

          <Typography.Text type={isFull ? 'warning' : 'secondary'}>
            {isFull
              ? t('catalog.full')
              : t('catalog.seats', {
                  taken: String(event.takenSeats),
                  max: String(event.maxPlayers),
                })}
          </Typography.Text>
        </div>
      </Card>
    </Link>
  )
}
