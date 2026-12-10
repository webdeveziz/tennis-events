import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import './i18n'
import './index.css'
import { createServices } from './services'
import { RootStore } from './stores/RootStore'

/**
 * Точка входа. Сервисы и сторы создаются здесь ровно один раз и
 * передаются вниз — синглтонов в модулях нет.
 */
const store = new RootStore(createServices())

const container = document.getElementById('root')
if (!container) throw new Error('В index.html нет элемента #root')

createRoot(container).render(
  <StrictMode>
    <App store={store} />
  </StrictMode>,
)
