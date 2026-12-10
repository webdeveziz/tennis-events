import { Layout } from 'antd'
import { observer } from 'mobx-react-lite'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { useStore } from '@/hooks/useStore'
import { PaymentModal } from '../payment/PaymentModal'
import { LanguageSwitch } from './LanguageSwitch'
import { UserMenu } from './UserMenu'

const navClass = ({ isActive }: { isActive: boolean }) =>
  isActive ? '!text-brand' : '!text-ink/70'

/** Каркас каждой страницы: шапка, содержимое и окно оплаты. */
export const AppLayout = observer(() => {
  const { auth } = useStore()
  const { t } = useTranslation()

  return (
    <Layout className="min-h-screen">
      <Layout.Header className="flex items-center gap-3 border-b border-black/5 sm:gap-6">
        {/* На телефоне вместо названия — только значок: иначе шапка не помещается. */}
        <Link
          to="/"
          aria-label={t('app.name')}
          className="flex shrink-0 items-center gap-2 text-lg font-semibold whitespace-nowrap !text-brand"
        >
          <img src="/favicon.svg" alt="" className="size-7" />
          <span className="hidden sm:inline">{t('app.name')}</span>
        </Link>

        <nav className="flex gap-4 whitespace-nowrap">
          <NavLink to="/" end className={navClass}>
            {t('nav.catalog')}
          </NavLink>
          {auth.isAuthenticated ? (
            <NavLink to="/bookings" className={navClass}>
              {t('nav.myBookings')}
            </NavLink>
          ) : null}
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
          <LanguageSwitch />
          <UserMenu />
        </div>
      </Layout.Header>

      <Layout.Content className="mx-auto w-full max-w-6xl px-4 py-8">
        <Outlet />
      </Layout.Content>

      {/* Одно окно на всё приложение: оплату открывают и карточка события, и экран брони. */}
      <PaymentModal />
    </Layout>
  )
})
