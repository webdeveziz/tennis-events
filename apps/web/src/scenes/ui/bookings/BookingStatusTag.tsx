import { Tag } from 'antd'
import { useTranslation } from 'react-i18next'
import type { BookingStatus } from '@tennis/shared'

const COLORS: Record<BookingStatus, string> = {
  pending: 'gold',
  paid: 'green',
  waitlisted: 'blue',
  cancelled: 'default',
  refunded: 'default',
}

export const BookingStatusTag = ({ status }: { status: BookingStatus }) => {
  const { t } = useTranslation()
  return <Tag color={COLORS[status]}>{t(`bookingStatus.${status}`)}</Tag>
}
