import { useEffect } from 'react'
import { Card, Skeleton, Tag, Typography } from 'antd'
import { observer } from 'mobx-react-lite'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { ErrorState } from '@/components/ErrorState'
import { useErrorText } from '@/hooks/useErrorText'
import { useStore } from '@/hooks/useStore'
import { formatDateTime, formatMoney } from '@/utils/format'
import { EventActions } from './EventActions'

/** Карточка события: описание, участники и запись. */
export const EventPage = observer(() => {
  const { id = '' } = useParams()
  const { eventDetails, bookings } = useStore()
  const { t, i18n } = useTranslation()
  const errorText = useErrorText()

  useEffect(() => {
    void eventDetails.load(id)
    return () => {
      eventDetails.cancel()
      // Ошибка записи на одно событие не должна встречать на другом.
      bookings.resetCreateError()
    }
  }, [id, eventDetails, bookings])

  const event = eventDetails.event

  if (eventDetails.status === 'error' && eventDetails.error) {
    return (
      <ErrorState
        message={errorText(eventDetails.error)}
        action={{ label: t('common.retry'), onClick: () => void eventDetails.load(id) }}
      />
    )
  }

  if (!event) return <Skeleton active paragraph={{ rows: 8 }} />

  return (
    <div className="flex flex-col gap-6">
      <Link to="/">← {t('event.back')}</Link>

      {/*
        Порядок блоков — для телефона: сначала что, где и когда, сразу за этим
        цена и кнопка записи, потом описание и участники. Иначе до кнопки
        пришлось бы листать весь текст. На десктопе карточка с ценой уходит в
        правую колонку на всю высоту и прилипает при прокрутке.
      */}
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-wrap gap-1">
            <Tag color="green">{t(`levels.${event.level}`)}</Tag>
            <Tag>{t(`formats.${event.format}`)}</Tag>
          </div>

          <Typography.Title level={2} className="!mb-0">
            {event.title}
          </Typography.Title>

          <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
            <dt className="text-ink/60">{t('event.when')}</dt>
            <dd className="m-0">
              {formatDateTime(event.startsAt, i18n.language)} ·{' '}
              {t('event.duration', { minutes: String(event.durationMinutes) })}
            </dd>
            <dt className="text-ink/60">{t('event.where')}</dt>
            <dd className="m-0">
              {event.venue.name}, {event.venue.address}
            </dd>
            <dt className="text-ink/60">{t('event.organizer')}</dt>
            <dd className="m-0">{event.organizer.displayName}</dd>
          </dl>
        </div>

        <Card className="h-fit lg:sticky lg:top-6 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div className="flex flex-col gap-4">
            <div>
              <Typography.Text type="secondary">{t('event.price')}</Typography.Text>
              <Typography.Title level={3} className="!mt-0 !mb-0">
                {event.priceKopecks === 0
                  ? t('catalog.free')
                  : formatMoney(event.priceKopecks, i18n.language)}
              </Typography.Title>
              <Typography.Text type="secondary" className="block">
                {t('catalog.seats', {
                  taken: String(event.takenSeats),
                  max: String(event.maxPlayers),
                })}
              </Typography.Text>
              {event.priceKopecks > 0 && event.paymentMode === 'onsite' ? (
                <Typography.Text type="secondary" className="block">
                  {t('event.payOnsite')}
                </Typography.Text>
              ) : null}
            </div>
            <EventActions />
          </div>
        </Card>

        <div className="flex min-w-0 flex-col gap-4">
          <Typography.Paragraph className="whitespace-pre-line">
            {event.description}
          </Typography.Paragraph>

          <section>
            <Typography.Title level={4}>
              {t('event.participants')} · {event.takenSeats}/{event.maxPlayers}
            </Typography.Title>
            {event.participants.length === 0 ? (
              <Typography.Text type="secondary">{t('event.noParticipants')}</Typography.Text>
            ) : (
              <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
                {event.participants.map((player) => (
                  <li key={player.id}>
                    <Tag>
                      {player.displayName} · {player.rating}
                    </Tag>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  )
})
