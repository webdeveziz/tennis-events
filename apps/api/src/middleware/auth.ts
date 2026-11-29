import type { RequestHandler } from 'express'
import type { UserRole } from '@tennis/shared'
import { verifyAccessToken } from '../lib/tokens.js'
import { ForbiddenError, UnauthorizedError } from '../errors/AppError.js'

/**
 * Кто делает запрос и что ему можно.
 *
 * Middleware в Express — это функция, которая стоит в цепочке ПЕРЕД
 * обработчиком маршрута. Она либо пропускает запрос дальше вызовом
 * `next()`, либо прерывает его, бросив ошибку.
 *
 * Здесь две такие функции:
 *   requireAuth  — пускает только с валидным access-токеном;
 *   requireRole  — пускает только нужные роли.
 *
 * Важно: это ЕДИНСТВЕННОЕ место, где решается вопрос доступа. Проверка
 * роли на фронтенде (скрыть кнопку, не пустить на страницу) — это удобство
 * для пользователя, а не защита: запрос можно отправить и мимо интерфейса.
 */

/** Данные о пользователе, которые middleware кладёт в запрос. */
export interface AuthenticatedUser {
  id: string
  role: UserRole
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthenticatedUser
    }
  }
}

const extractToken = (header: string | undefined): string | null => {
  if (!header) return null
  const [scheme, value] = header.split(' ')
  if (scheme !== 'Bearer' || !value) return null
  return value
}

/**
 * Читает токен, если он есть, но не требует его.
 * Нужно там, где ответ зависит от того, вошёл ли пользователь, но
 * страница доступна и гостю — например, карточка события показывает
 * «вы уже записаны» только своим.
 */
export const optionalAuth: RequestHandler = async (req, _res, next) => {
  const token = extractToken(req.headers.authorization)
  if (!token) return next()

  try {
    const payload = await verifyAccessToken(token)
    req.user = { id: payload.sub, role: payload.role }
  } catch {
    // Протухший токен здесь не ошибка — просто считаем гостем.
  }
  next()
}

/** Требует валидный токен. Без него дальше не пускает. */
export const requireAuth: RequestHandler = async (req, _res, next) => {
  const token = extractToken(req.headers.authorization)
  if (!token) throw new UnauthorizedError()

  const payload = await verifyAccessToken(token)
  req.user = { id: payload.sub, role: payload.role }
  next()
}

/**
 * Требует одну из перечисленных ролей. Ставится ПОСЛЕ requireAuth:
 *   router.post('/', requireAuth, requireRole('organizer', 'admin'), handler)
 */
export const requireRole =
  (...roles: UserRole[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user) throw new UnauthorizedError()
    if (!roles.includes(req.user.role)) {
      throw new ForbiddenError('Это действие доступно другой роли')
    }
    next()
  }
