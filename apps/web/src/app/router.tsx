import { createBrowserRouter } from 'react-router-dom'
import { PageContainer } from '@/components/PageContainer'
import { LoginPage } from '@/scenes/ui/auth/LoginPage'
import { RegisterPage } from '@/scenes/ui/auth/RegisterPage'
import { VerifyEmailPage } from '@/scenes/ui/auth/VerifyEmailPage'
import { RequireAuth } from '@/scenes/ui/auth/RequireAuth'
import { BookingPage } from '@/scenes/ui/bookings/BookingPage'
import { MyBookingsPage } from '@/scenes/ui/bookings/MyBookingsPage'
import { CatalogPage } from '@/scenes/ui/catalog/CatalogPage'
import { EventPage } from '@/scenes/ui/event/EventPage'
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
      // Главная — на всю ширину окна: баннер со стадионом от края до края.
      { index: true, element: <CatalogPage /> },
      {
        element: <PageContainer />,
        children: [
          { path: 'events/:id', element: <EventPage /> },
          {
            path: 'bookings',
            element: (
              <RequireAuth>
                <MyBookingsPage />
              </RequireAuth>
            ),
          },
          {
            // Сюда платёжный провайдер возвращает пользователя после оплаты.
            path: 'bookings/:id',
            element: (
              <RequireAuth>
                <BookingPage />
              </RequireAuth>
            ),
          },
          { path: 'login', element: <LoginPage /> },
          { path: 'register', element: <RegisterPage /> },
          // Сюда ведёт ссылка из письма «подтвердите почту».
          { path: 'verify-email', element: <VerifyEmailPage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
])
