import type { ReactNode } from 'react'
import { observer } from 'mobx-react-lite'
import { useStore } from '@/hooks/useStore'
import { NotFoundPage } from '../NotFoundPage'
import { RequireAuth } from './RequireAuth'

/**
 * Кабинет организатора: гостя — на вход, игрока — на «не найдено».
 *
 * Игроку не говорим «нет прав»: так же отвечает и сервер на чужое, а
 * кабинет для игрока просто не существует. Защита всё равно на сервере —
 * здесь только не показываем экран, который ничего не сможет загрузить.
 */
export const RequireOrganizer = observer(({ children }: { children: ReactNode }) => {
  const { auth } = useStore()

  return <RequireAuth>{auth.isOrganizer ? children : <NotFoundPage />}</RequireAuth>
})
