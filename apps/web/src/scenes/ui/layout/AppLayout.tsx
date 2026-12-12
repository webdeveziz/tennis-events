import { Layout } from 'antd'
import { observer } from 'mobx-react-lite'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { useStore } from '@/hooks/useStore'
import { EmailVerificationBanner } from '../auth/EmailVerificationBanner'
import { PaymentModal } from '../payment/PaymentModal'
import { LanguageSwitch } from './LanguageSwitch'
import { MobileTabBar } from './MobileTabBar'
import { UserMenu } from './UserMenu'

const navClass = ({ isActive }: { isActive: boolean }) =>
  isActive ? '!text-brand' : '!text-ink/70'

/**
 * Каркас каждой страницы: шапка, содержимое и окно оплаты. На телефоне
 * ссылки разделов уходят из шапки в нижнюю панель вкладок.
 */
export const AppLayout = observer(() => {
  const { auth } = useStore()
  const { t } = useTranslation()

  return (
    // Снизу на телефоне — место под панель вкладок, чтобы она не закрывала конец страницы.
    <Layout className="min-h-screen pb-[calc(3.5rem+env(safe-area-inset-bottom))] sm:pb-0">
      <Layout.Header className="flex items-center gap-3 border-b border-black/5 sm:gap-6">
        {/* На самых узких экранах (до 360 px) — только значок: иначе шапка не помещается. */}
        <Link
          to="/"
          aria-label={t('app.name')}
          className="flex shrink-0 items-center gap-2 text-lg font-semibold whitespace-nowrap !text-brand"
        >
          <img src="/favicon.svg" alt="" className="size-7" />
          <span className="hidden min-[361px]:inline">{t('app.name')}</span>
        </Link>

        <nav className="hidden gap-4 whitespace-nowrap sm:flex">
          <NavLink to="/" end className={navClass}>
            {t('nav.catalog')}
          </NavLink>
          {auth.isAuthenticated ? (
            <NavLink to="/bookings" className={navClass}>
              {t('nav.myBookings')}
            </NavLink>
          ) : null}
          {auth.isOrganizer ? (
            <NavLink to="/organizer" className={navClass}>
              {t('nav.organizer')}
            </NavLink>
          ) : null}
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
          <LanguageSwitch />
          <UserMenu />
        </div>
      </Layout.Header>

      <EmailVerificationBanner />

      {/* Ширину содержимого задают сами страницы (см. PageContainer): главная — на весь экран. */}
      <Layout.Content className="w-full">
        <Outlet />
      </Layout.Content>

      {/* Одно окно на всё приложение: оплату открывают и карточка события, и экран брони. */}
      <PaymentModal />
      <MobileTabBar />
    </Layout>
  )
})
