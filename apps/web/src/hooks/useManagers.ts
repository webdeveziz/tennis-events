import { createContext, useContext } from 'react'
import type { Managers } from '@/managers'

/** Доступ к менеджерам из компонентов — так же, как к сторам, через контекст. */
export const ManagersContext = createContext<Managers | null>(null)

export const useManagers = (): Managers => {
  const managers = useContext(ManagersContext)
  if (!managers) throw new Error('useManagers вызван вне ManagersContext.Provider')
  return managers
}
