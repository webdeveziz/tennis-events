import { useState } from 'react'
import { BellOutlined } from '@ant-design/icons'
import { Badge, Button, Drawer, Empty, Popover, Typography } from 'antd'
import { observer } from 'mobx-react-lite'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { PHONE_MEDIA_QUERY } from '@/config/layout'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { useStore } from '@/hooks/useStore'
import { formatDateTime } from '@/utils/format'
import { useNotificationView } from './useNotificationView'

/**
 * Колокольчик в шапке: счётчик непрочитанных и список последних уведомлений.
 * Клик по уведомлению отмечает его прочитанным и ведёт туда, где можно
 * что-то сделать, — на бронь или на событие.
 */
export const NotificationBell = observer(() => {
  const { notifications } = useStore()
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const view = useNotificationView()
  const [open, setOpen] = useState(false)
  const isPhone = useMediaQuery(PHONE_MEDIA_QUERY)

  const openItem = (id: string, link: string) => {
    void notifications.markRead(id)
    setOpen(false)
    void navigate(link)
  }

  const content = (
    <div className="flex w-full flex-col sm:w-80">
      {notifications.items.length === 0 ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('notifications.empty')} />
      ) : (
        <ul className="m-0 flex max-h-96 list-none flex-col overflow-y-auto p-0">
          {notifications.items.map((notification) => {
            const { text, link } = view(notification)
            const unread = notification.readAt === null
            return (
              <li key={notification.id}>
                <button
                  type="button"
                  onClick={() => openItem(notification.id, link)}
                  className={`flex w-full cursor-pointer gap-2 rounded-md border-0 px-2 py-2 text-left hover:bg-black/5 ${unread ? 'bg-brand/5' : 'bg-transparent'}`}
                >
                  <span
                    aria-hidden
                    className={`mt-1.5 size-2 shrink-0 rounded-full ${unread ? 'bg-brand' : 'bg-transparent'}`}
                  />
                  <span className="flex flex-col">
                    <Typography.Text strong={unread}>{text}</Typography.Text>
                    <Typography.Text type="secondary" className="text-xs">
                      {formatDateTime(notification.createdAt, i18n.language)}
                    </Typography.Text>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )

  const title = (
    <div className="flex items-center justify-between gap-2">
      <span>{t('notifications.title')}</span>
      {notifications.hasUnread ? (
        <Button size="small" type="link" onClick={() => void notifications.markAllRead()}>
          {t('notifications.readAll')}
        </Button>
      ) : null}
    </div>
  )

  const bell = (
    <Badge count={notifications.unreadCount} size="small" offset={[-4, 4]}>
      <Button
        type="text"
        shape="circle"
        icon={<BellOutlined />}
        onClick={isPhone ? () => setOpen(true) : undefined}
        aria-label={
          notifications.hasUnread
            ? `${t('notifications.open')}. ${t('notifications.unread', { count: notifications.unreadCount })}`
            : t('notifications.open')
        }
      />
    </Badge>
  )

  /**
   * На телефоне — панель сверху во всю ширину. Всплывающее окно у
   * колокольчика там не помещается: колокольчик у правого края, а слева от
   * него места меньше, чем ширина списка.
   */
  if (isPhone) {
    return (
      <>
        {bell}
        <Drawer
          open={open}
          onClose={() => setOpen(false)}
          placement="top"
          size="auto"
          title={title}
          styles={{ body: { padding: 12 } }}
        >
          {content}
        </Drawer>
      </>
    )
  }

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      trigger="click"
      placement="bottomRight"
      title={title}
      content={content}
    >
      {bell}
    </Popover>
  )
})
