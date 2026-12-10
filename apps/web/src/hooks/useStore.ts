import { createContext, useContext } from 'react'
import type { RootStore } from '@/stores/RootStore'

/**
 * Доступ к сторам из компонентов.
 *
 * Контекст, а не импорт синглтона: так в тесте или в Storybook компонент
 * можно отрисовать с другим стором, ничего не подменяя в модулях.
 */
export const StoreContext = createContext<RootStore | null>(null)

export const useStore = (): RootStore => {
  const store = useContext(StoreContext)
  if (!store) throw new Error('useStore вызван вне StoreContext.Provider')
  return store
}
