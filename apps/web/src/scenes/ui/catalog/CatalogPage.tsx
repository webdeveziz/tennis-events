import { useEffect } from 'react'
import { Card, Empty, Pagination, Skeleton, Typography } from 'antd'
import { observer } from 'mobx-react-lite'
import { useTranslation } from 'react-i18next'
import { ErrorState } from '@/components/ErrorState'
import { PAGE_COLUMN } from '@/config/layout'
import { useErrorText } from '@/hooks/useErrorText'
import { useStore } from '@/hooks/useStore'
import { CatalogFilters } from './CatalogFilters'
import { CourtHero } from './CourtHero'
import { EventCard } from './EventCard'

const grid = 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3'

/**
 * Каталог предстоящих событий. Главная страница: баннер со стадионом на всю
 * ширину окна, под ним — список в обычной колонке.
 */
export const CatalogPage = observer(() => {
  const { events } = useStore()
  const { t } = useTranslation()
  const errorText = useErrorText()

  useEffect(() => {
    void events.load()
    return () => events.cancel()
  }, [events])

  return (
    <>
      <CourtHero />

      <div className={`${PAGE_COLUMN} flex flex-col gap-6`}>
        <Typography.Title level={2} className="!mb-0">
          {t('catalog.title')}
        </Typography.Title>

        <CatalogFilters />

        {events.status === 'error' && events.error ? (
          <ErrorState
            message={errorText(events.error)}
            action={{ label: t('common.retry'), onClick: () => void events.load() }}
          />
        ) : null}

        {/* Скелетоны только на первой загрузке: при смене фильтра старый список остаётся на месте. */}
        {events.isLoading && events.items.length === 0 ? (
          <div className={grid}>
            {Array.from({ length: 3 }, (_, index) => (
              <Card key={index}>
                <Skeleton active />
              </Card>
            ))}
          </div>
        ) : null}

        {events.isEmpty ? <Empty description={t('catalog.empty')} /> : null}

        {events.items.length > 0 && events.status !== 'error' ? (
          <div className={grid} aria-busy={events.isLoading}>
            {events.items.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        ) : null}

        {events.total > events.pageSize ? (
          <Pagination
            className="self-center"
            current={events.page}
            pageSize={events.pageSize}
            total={events.total}
            showSizeChanger={false}
            onChange={(page) => events.setPage(page)}
          />
        ) : null}
      </div>
    </>
  )
})
