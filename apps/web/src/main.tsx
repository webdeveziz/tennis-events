import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { router } from './app/router'
import './i18n'
import './index.css'
import { createManagers } from './managers'
import { createServices } from './services'
import { RootStore } from './stores/RootStore'

/**
 * Точка входа. Сервисы, сторы и менеджеры создаются здесь ровно один раз
 * и передаются вниз — синглтонов в модулях нет.
 */
const store = new RootStore(createServices())

const managers = createManagers(store, {
  go: (path, state) => void router.navigate(path, { state }),
  // Уход на страницу провайдера — полноценный переход, а не навигация роутера.
  leave: (url) => window.location.assign(url),
})

const container = document.getElementById('root')
if (!container) throw new Error('В index.html нет элемента #root')

createRoot(container).render(
  <StrictMode>
    <App store={store} managers={managers} />
  </StrictMode>,
)
