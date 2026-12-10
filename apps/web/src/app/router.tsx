import { createBrowserRouter } from 'react-router-dom'
import { LoginPage } from '@/scenes/ui/auth/LoginPage'
import { CatalogPage } from '@/scenes/ui/catalog/CatalogPage'
import { AppLayout } from '@/scenes/ui/layout/AppLayout'
import { NotFoundPage } from '@/scenes/ui/NotFoundPage'

/**
 * Маршруты приложения. Здесь только то, что уже работает: экраны,
 * которых ещё нет, не получают ни маршрута, ни ссылки.
 */
export const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      { index: true, element: <CatalogPage /> },
      { path: 'login', element: <LoginPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
