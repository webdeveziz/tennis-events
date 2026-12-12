import { Tag } from 'antd'
import { useTranslation } from 'react-i18next'
import type { EventStatus } from '@tennis/shared'

const COLORS: Record<EventStatus, string> = {
  draft: 'default',
  published: 'green',
  completed: 'blue',
  cancelled: 'red',
}

export const EventStatusTag = ({ status }: { status: EventStatus }) => {
  const { t } = useTranslation()
  return <Tag color={COLORS[status]}>{t(`eventStatus.${status}`)}</Tag>
}
