import type { ReactNode } from 'react'
import {
  CalendarOutlined,
  LoginOutlined,
  ProfileOutlined,
  ScheduleOutlined,
} from '@ant-design/icons'
import { observer } from 'mobx-react-lite'
import { useTranslation } from 'react-i18next'
import { NavLink, useLocation } from 'react-router-dom'
import { useStore } from '@/hooks/useStore'

interface Tab {
  to: string
  icon: ReactNode
  label: string
  end?: boolean
  state?: unknown
}

const tabClass = ({ isActive }: { isActive: boolean }) =>
  `flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs ${isActive ? '!text-brand' : '!text-ink/60'}`

/**
 * Нижняя панель вкладок на телефоне — вместо ссылок в шапке: до неё
 * достаёт большой палец, и шапка не распирается на узком экране. На
 * планшете и десктопе её нет (`sm:hidden`), там навигация в шапке.
 *
 * Отступ снизу — под «полоску» домой на iPhone (safe-area-inset-bottom),
 * иначе вкладки окажутся под ней.
 */
export const MobileTabBar = observer(() => {
  const { auth } = useStore()
  const { t } = useTranslation()
  const location = useLocation()

  const tabs: Tab[] = [{ to: '/', end: true, icon: <CalendarOutlined />, label: t('nav.catalog') }]
  if (auth.isAuthenticated) {
    tabs.push({ to: '/bookings', icon: <ProfileOutlined />, label: t('nav.myBookings') })
  }
  if (auth.isOrganizer) {
    tabs.push({ to: '/organizer', icon: <ScheduleOutlined />, label: t('nav.organizer') })
  }
  // Пока сессия восстанавливается, «Войти» не показываем, чтобы не мигала.
  if (auth.isResolved && !auth.isAuthenticated) {
    tabs.push({
      to: '/login',
      icon: <LoginOutlined />,
      label: t('auth.login'),
      state: { from: location.pathname },
    })
  }

  return (
    <nav
      aria-label={t('nav.label')}
      className="fixed inset-x-0 bottom-0 z-20 flex border-t border-black/5 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden"
    >
      {tabs.map((tab) => (
        <NavLink key={tab.to} to={tab.to} end={tab.end} state={tab.state} className={tabClass}>
          <span aria-hidden className="text-xl leading-none">
            {tab.icon}
          </span>
          {tab.label}
        </NavLink>
      ))}
    </nav>
  )
})
