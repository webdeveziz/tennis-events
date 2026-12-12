import { Outlet } from 'react-router-dom'
import { PAGE_COLUMN } from '@/config/layout'

/**
 * Слой маршрутов с обычной шириной страницы.
 *
 * Вынесен отдельно, а не зашит в общий каркас, чтобы страница могла выйти
 * на всю ширину окна (баннер на главной) и сама решить, где её содержимое
 * снова сужается до колонки.
 */
export const PageContainer = () => (
  <div className={PAGE_COLUMN}>
    <Outlet />
  </div>
)
