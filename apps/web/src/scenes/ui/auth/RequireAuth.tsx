import type { ReactNode } from 'react'
import { observer } from 'mobx-react-lite'
import { Navigate, useLocation } from 'react-router-dom'
import { useStore } from '@/hooks/useStore'

/**
 * Пускает на экран только вошедшего пользователя, остальных — на вход
 * с адресом возврата.
 *
 * Это удобство, а не защита: данные чужой брони всё равно не отдаст
 * сервер. Здесь мы лишь не показываем гостю экран, который ему ничего не
 * покажет.
 */
export const RequireAuth = observer(({ children }: { children: ReactNode }) => {
  const { auth } = useStore()
  const location = useLocation()

  if (!auth.isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }

  return children
})
