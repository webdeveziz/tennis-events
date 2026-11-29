import type { CurrentUser, LoginInput, RegisterInput, UpdateProfileInput } from '@tennis/shared'
import { ConflictError, UnauthorizedError } from '../../errors/AppError.js'
import { hashPassword, verifyPassword } from '../../lib/password.js'
import {
  ACCESS_TOKEN_TTL_SECONDS,
  createRefreshToken,
  hashRefreshToken,
  refreshTokenExpiry,
  signAccessToken,
} from '../../lib/tokens.js'
import { logger } from '../../lib/logger.js'
import * as repo from './auth.repository.js'
import { toCurrentUser } from './dto/auth.dto.js'

/**
 * Бизнес-логика аутентификации.
 *
 * Правило слоя: здесь НЕТ ни `req`, ни `res`, ни HTTP-кодов, ни куки.
 * Сервис умеет только одно — выполнять операции домена и бросать ошибку
 * из errors/, если операция невозможна. Благодаря этому его можно позвать
 * из теста или из скрипта, не поднимая сервер.
 *
 * Куку с refresh-токеном ставит контроллер: кука — это деталь HTTP.
 */

/** То, что сервис отдаёт наверх после успешного входа. */
export interface Session {
  user: CurrentUser
  accessToken: string
  expiresIn: number
  /** Сырой refresh-токен. Контроллер положит его в httpOnly-куку. */
  refreshToken: string
}

const issueSession = async (
  user: Parameters<typeof toCurrentUser>[0],
  userAgent?: string,
): Promise<Session> => {
  const accessToken = await signAccessToken({ sub: user.id, role: user.role })
  const refresh = createRefreshToken()

  await repo.saveRefreshToken({
    userId: user.id,
    tokenHash: refresh.hash,
    expiresAt: refreshTokenExpiry(),
    userAgent,
  })

  return {
    user: toCurrentUser(user),
    accessToken,
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    refreshToken: refresh.raw,
  }
}

export const register = async (input: RegisterInput, userAgent?: string): Promise<Session> => {
  const existing = await repo.findUserByEmail(input.email)
  if (existing) {
    throw new ConflictError('Этот адрес уже зарегистрирован', { email: 'Адрес уже занят' })
  }

  const user = await repo.createUser({
    email: input.email,
    passwordHash: await hashPassword(input.password),
    displayName: input.displayName,
    level: input.level,
  })

  logger.info({ userId: user.id }, 'Зарегистрирован пользователь')

  return issueSession(user, userAgent)
}

export const login = async (input: LoginInput, userAgent?: string): Promise<Session> => {
  const user = await repo.findUserByEmail(input.email)

  /**
   * Сообщение одно и то же для «нет такого адреса» и «неверный пароль».
   * Разные ответы превращают форму входа в способ проверить, есть ли
   * у вас аккаунт на этом сайте.
   */
  const invalid = new UnauthorizedError('Неверная почта или пароль')

  if (!user) {
    /**
     * Хешируем вхолостую. Без этого ответ «нет такого пользователя»
     * возвращался бы заметно быстрее, чем «пароль не тот», и по времени
     * ответа всё равно можно было бы отличить одно от другого.
     */
    await hashPassword(input.password)
    throw invalid
  }

  if (!(await verifyPassword(user.passwordHash, input.password))) throw invalid

  return issueSession(user, userAgent)
}

/**
 * Обновление сессии по refresh-токену.
 *
 * Применяется РОТАЦИЯ: старый токен сразу отзывается, клиент получает
 * новый. Это даёт обнаружение кражи — если отозванный токен предъявили
 * повторно, значит им владеет кто-то ещё, и все сессии пользователя
 * гасятся.
 */
export const refresh = async (rawToken: string, userAgent?: string): Promise<Session> => {
  const stored = await repo.findRefreshToken(hashRefreshToken(rawToken))

  if (!stored) throw new UnauthorizedError('Сессия не найдена, войдите заново')

  if (stored.revokedAt) {
    logger.warn({ userId: stored.userId }, 'Повторное использование отозванного refresh-токена')
    await repo.revokeAllUserTokens(stored.userId)
    throw new UnauthorizedError('Сессия была завершена. Войдите заново')
  }

  if (stored.expiresAt < new Date()) {
    await repo.revokeRefreshToken(stored.id)
    throw new UnauthorizedError('Сессия истекла, войдите заново')
  }

  await repo.revokeRefreshToken(stored.id)

  return issueSession(stored.user, userAgent)
}

/** Выход с текущего устройства. Чужой или неизвестный токен молча игнорируем. */
export const logout = async (rawToken: string | undefined): Promise<void> => {
  if (!rawToken) return

  const stored = await repo.findRefreshToken(hashRefreshToken(rawToken))
  if (stored && !stored.revokedAt) await repo.revokeRefreshToken(stored.id)
}

/** Выход со всех устройств. */
export const logoutEverywhere = async (userId: string): Promise<void> => {
  await repo.revokeAllUserTokens(userId)
}

export const getProfile = async (userId: string): Promise<CurrentUser> => {
  const user = await repo.findUserById(userId)
  // Токен валиден, а пользователя нет — аккаунт удалили, пока сессия жила.
  if (!user) throw new UnauthorizedError('Аккаунт не найден')

  return toCurrentUser(user)
}

export const updateProfile = async (
  userId: string,
  input: UpdateProfileInput,
): Promise<CurrentUser> => toCurrentUser(await repo.updateUser(userId, input))
