import { useEffect } from 'react'
import { PlusOutlined } from '@ant-design/icons'
import { Button, Card, Empty, Pagination, Skeleton, Typography } from 'antd'
import { observer } from 'mobx-react-lite'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { ErrorState } from '@/components/ErrorState'
import { useErrorText } from '@/hooks/useErrorText'
import { useStore } from '@/hooks/useStore'
import { formatDateTime } from '@/utils/format'
import { EventStatusTag } from './EventStatusTag'

/** Кабинет организатора: свои события, включая черновики и отменённые. */
export const OrganizerEventsPage = observer(() => {
  const { organizerEvents } = useStore()
  const { t, i18n } = useTranslation()
  const errorText = useErrorText()
  const navigate = useNavigate()

  useEffect(() => {
    void organizerEvents.load()
    return () => organizerEvents.cancel()
  }, [organizerEvents])

  const createButton = (
    <Button
      type="primary"
      icon={<PlusOutlined />}
      onClick={() => void navigate('/organizer/events/new')}
    >
      {t('organizer.create')}
    </Button>
  )

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Typography.Title level={2} className="!mb-0">
          {t('organizer.title')}
        </Typography.Title>
        {organizerEvents.isEmpty ? null : createButton}
      </div>

      {organizerEvents.status === 'error' && organizerEvents.error ? (
        <ErrorState
          message={errorText(organizerEvents.error)}
          action={{ label: t('common.retry'), onClick: () => void organizerEvents.load() }}
        />
      ) : null}

      {organizerEvents.status === 'loading' && organizerEvents.items.length === 0 ? (
        <Skeleton active paragraph={{ rows: 6 }} />
      ) : null}

      {organizerEvents.isEmpty ? (
        <Empty description={t('organizer.empty')}>{createButton}</Empty>
      ) : null}

      {organizerEvents.status !== 'error' && organizerEvents.items.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {organizerEvents.items.map((event) => (
            <li key={event.id}>
              <Link to={`/organizer/events/${event.id}`} className="block">
                <Card hoverable size="small">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <Typography.Text strong className="block truncate">
                        {event.title}
                      </Typography.Text>
                      <Typography.Text type="secondary" className="block">
                        {formatDateTime(event.startsAt, i18n.language)} · {event.venue.name}
                      </Typography.Text>
                      <Typography.Text type="secondary" className="block">
                        {t('organizer.seats', {
                          taken: String(event.takenSeats),
                          max: String(event.maxPlayers),
                        })}
                      </Typography.Text>
                    </div>
                    <EventStatusTag status={event.status} />
                  </div>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}

      {organizerEvents.total > organizerEvents.pageSize ? (
        <Pagination
          className="self-center"
          current={organizerEvents.page}
          pageSize={organizerEvents.pageSize}
          total={organizerEvents.total}
          showSizeChanger={false}
          onChange={(page) => organizerEvents.setPage(page)}
        />
      ) : null}
    </div>
  )
})
