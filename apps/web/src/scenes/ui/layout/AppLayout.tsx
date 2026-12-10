import { Layout } from 'antd'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { LanguageSwitch } from './LanguageSwitch'
import { UserMenu } from './UserMenu'

/** Каркас каждой страницы: шапка и содержимое. */
export const AppLayout = () => {
  const { t } = useTranslation()

  return (
    <Layout className="min-h-screen">
      <Layout.Header className="flex items-center gap-3 border-b border-black/5 sm:gap-6">
        <Link to="/" className="text-lg font-semibold whitespace-nowrap !text-brand">
          {t('app.name')}
        </Link>

        <nav className="flex gap-4">
          <NavLink
            to="/"
            end
            className={({ isActive }) => (isActive ? '!text-brand' : '!text-ink/70')}
          >
            {t('nav.catalog')}
          </NavLink>
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
          <LanguageSwitch />
          <UserMenu />
        </div>
      </Layout.Header>

      <Layout.Content className="mx-auto w-full max-w-6xl px-4 py-8">
        <Outlet />
      </Layout.Content>
    </Layout>
  )
}
