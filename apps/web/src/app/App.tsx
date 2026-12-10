import { useEffect } from 'react'
import { App as AntApp, ConfigProvider } from 'antd'
import enUS from 'antd/locale/en_US'
import ruRU from 'antd/locale/ru_RU'
import { observer } from 'mobx-react-lite'
import { useTranslation } from 'react-i18next'
import { RouterProvider } from 'react-router-dom'
import { FullPageSpinner } from '@/components/FullPageSpinner'
import { theme } from '@/config/theme'
import { StoreContext } from '@/hooks/useStore'
import type { RootStore } from '@/stores/RootStore'
import { router } from './router'

interface AppProps {
  store: RootStore
}

/**
 * Корень приложения: провайдеры и запуск.
 *
 * Здесь же — единственный запрос при старте: восстановить сессию. По
 * правилам проекта сторы сами в конструкторе ничего не грузят, загрузку
 * запускает app/.
 */
export const App = observer(({ store }: AppProps) => {
  const { i18n } = useTranslation()

  useEffect(() => {
    void store.auth.restoreSession()
  }, [store])

  return (
    <ConfigProvider theme={theme} locale={i18n.language === 'en' ? enUS : ruRU}>
      <AntApp>
        <StoreContext.Provider value={store}>
          {/* Пока не ясно, кто пользователь, страницы не рисуем: иначе защищённый
              экран успел бы решить, что пользователь — гость. */}
          {store.auth.isResolved ? <RouterProvider router={router} /> : <FullPageSpinner />}
        </StoreContext.Provider>
      </AntApp>
    </ConfigProvider>
  )
})
