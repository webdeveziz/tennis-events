import { Button, Typography } from 'antd'
import { observer } from 'mobx-react-lite'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import { useStore } from '@/hooks/useStore'
import { NotificationBell } from '../notifications/NotificationBell'

/** Правый край шапки: имя и «Выйти» либо «Войти». */
export const UserMenu = observer(() => {
  const { auth } = useStore()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const location = useLocation()

  // Пока сессия не восстановлена, ничего не показываем, чтобы «Войти» не мигнула.
  if (!auth.isResolved) return null

  if (auth.user) {
    return (
      <div className="flex items-center gap-3">
        <NotificationBell />
        <Typography.Text className="hidden sm:inline">{auth.user.displayName}</Typography.Text>
        <Button onClick={() => void auth.logout()}>{t('auth.logout')}</Button>
      </div>
    )
  }

  return (
    <Button
      type="primary"
      onClick={() => void navigate('/login', { state: { from: location.pathname } })}
    >
      {t('auth.login')}
    </Button>
  )
})
