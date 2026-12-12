import { useLocation } from 'react-router-dom'

/** Экраны входа и регистрации: возвращать на них вошедшего бессмысленно. */
const AUTH_PATHS = ['/login', '/register']

/**
 * Куда вернуть пользователя после входа или регистрации: туда, откуда его
 * отправили на вход (адрес лежит в `location.state.from`).
 *
 * Свои экраны исключены: вкладка «Войти», нажатая на самом экране входа,
 * передала бы сюда '/login', и вошедшего бесконечно перенаправляло бы на вход.
 */
export const useReturnPath = (): string => {
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from
  return from?.startsWith('/') && !AUTH_PATHS.includes(from) ? from : '/'
}
