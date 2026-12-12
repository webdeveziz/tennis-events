import { Select } from 'antd'
import { observer } from 'mobx-react-lite'
import { useTranslation } from 'react-i18next'
import { EVENT_FORMATS, PLAYER_LEVELS } from '@tennis/shared'
import { useStore } from '@/hooks/useStore'

/** Фильтры каталога. Значения живут в сторе — экран их только показывает. */
export const CatalogFilters = observer(() => {
  const { events } = useStore()
  const { t } = useTranslation()

  return (
    // На телефоне — два поля на всю ширину, по половине: в них проще попасть пальцем.
    <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap">
      <Select
        className="min-w-0 sm:min-w-48"
        allowClear
        aria-label={t('catalog.level')}
        placeholder={t('catalog.anyLevel')}
        value={events.filters.level}
        onChange={(value) => events.setFilter('level', value)}
        options={PLAYER_LEVELS.map((level) => ({ value: level, label: t(`levels.${level}`) }))}
      />
      <Select
        className="min-w-0 sm:min-w-48"
        allowClear
        aria-label={t('catalog.format')}
        placeholder={t('catalog.anyFormat')}
        value={events.filters.format}
        onChange={(value) => events.setFilter('format', value)}
        options={EVENT_FORMATS.map((format) => ({ value: format, label: t(`formats.${format}`) }))}
      />
    </div>
  )
})
