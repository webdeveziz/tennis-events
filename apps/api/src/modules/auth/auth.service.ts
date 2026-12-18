import type { User } from '@prisma/client'
import type { CurrentUser, LoginInput, RegisterInput, UpdateProfileInput } from '@tennis/shared'
import {
  EMAIL_VERIFICATION_RESEND_SECONDS,
  EMAIL_VERIFICATION_TTL_HOURS,
} from '../../config/auth.js'
import { env } from '../../config/env.js'
import {
  ConflictError,
  TooManyRequestsError,
  UnauthorizedError,
  UpstreamError,
  ValidationError,
} from '../../errors/AppError.js'
import { mailProvider } from '../../lib/mail/index.js'
import { hashPassword, verifyPassword } from '../../lib/password.js'
import {
  ACCESS_TOKEN_TTL_SECONDS,
  createLinkToken,
  createRefreshToken,
  hashLinkToken,
  hashRefreshToken,
  refreshTokenExpiry,
  signAccessToken,
} from '../../lib/tokens.js'
import { logger } from '../../lib/logger.js'
import * as repo from './auth.repository.js'
import { toCurrentUser } from './dto/auth.dto.js'
import { verificationEmail, verificationLink } from './verificationEmail.js'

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

  /**
   * Письмо со ссылкой подтверждения. Если почтовый сервер не ответил,
   * регистрация всё равно удаётся: аккаунт рабочий и без подтверждения, а
   * письмо человек запросит ещё раз кнопкой на сайте.
   */
  try {
    await sendVerificationEmail(user)
  } catch (error) {
    logger.error({ err: error, userId: user.id }, 'Не удалось отправить письмо подтверждения')
  }

  return issueSession(user, userAgent)
}

/* ── Подтверждение почты ──────────────────────────────────────────────── */

/**
 * Выдать новую ссылку и отправить письмо. Старые неиспользованные ссылки
 * гаснут: в силе только ссылка из последнего письма.
 */
const sendVerificationEmail = async (user: User, now = new Date()): Promise<void> => {
  await repo.expireUnusedEmailVerificationTokens(user.id, now)

  const token = createLinkToken()
  await repo.saveEmailVerificationToken({
    userId: user.id,
    tokenHash: token.hash,
    expiresAt: new Date(now.getTime() + EMAIL_VERIFICATION_TTL_HOURS * 60 * 60 * 1000),
  })

  await mailProvider.send(
    verificationEmail({
      to: user.email,
      displayName: user.displayName,
      link: verificationLink(env.APP_PUBLIC_URL, token.raw),
    }),
  )
}

/** «Отправить письмо ещё раз» — для вошедшего пользователя с неподтверждённой почтой. */
export const resendVerificationEmail = async (userId: string): Promise<void> => {
  const user = await repo.findUserById(userId)
  if (!user) throw new UnauthorizedError()
  if (user.emailVerifiedAt) throw new ConflictError('Почта уже подтверждена')

  const now = new Date()
  const latest = await repo.findLatestEmailVerificationToken(user.id)
  if (latest) {
    const waitSeconds = Math.ceil(
      EMAIL_VERIFICATION_RESEND_SECONDS - (now.getTime() - latest.createdAt.getTime()) / 1000,
    )
    if (waitSeconds > 0) {
      throw new TooManyRequestsError(`Письмо уже отправлено. Следующее — через ${waitSeconds} с`)
    }
  }

  try {
    await sendVerificationEmail(user, now)
  } catch (error) {
    logger.error({ err: error, userId }, 'Не удалось отправить письмо подтверждения')
    throw new UpstreamError('Не удалось отправить письмо, попробуйте позже')
  }
}

/**
 * Переход по ссылке из письма. Вход не нужен: ссылку часто открывают на
 * другом устройстве (письмо — в телефоне, сайт — на компьютере), и сам
 * токен доказывает, что человек владеет этой почтой.
 *
 * Повторный переход по уже сработавшей ссылке — не ошибка: почта
 * подтверждена, это и показываем.
 */
export const verifyEmail = async (rawToken: string): Promise<CurrentUser> => {
  const token = await repo.findEmailVerificationToken(hashLinkToken(rawToken))
  // Одна и та же ошибка для «нет такой», «устарела» и «уже заменена новой»:
  // что делать человеку, одинаково — запросить письмо ещё раз.
  const invalid = new ValidationError(
    'Ссылка устарела или недействительна. Отправьте письмо ещё раз',
  )

  if (!token) throw invalid
  if (token.user.emailVerifiedAt) return toCurrentUser(token.user)

  const now = new Date()
  if (token.usedAt || token.expiresAt <= now) throw invalid

  const user = await repo.transaction(async (tx) => {
    await repo.markEmailVerificationTokenUsed(tx, token.id, now)
    return repo.markEmailVerified(tx, token.userId, now)
  })

  logger.info({ userId: user.id }, 'Почта подтверждена')
  return toCurrentUser(user)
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
 *
 * Отзыв атомарный (consumeRefreshToken): из одновременных запросов с одним
 * токеном новый получает ровно один. Токен, отозванный меньше
 * REFRESH_REUSE_GRACE_MS назад, — почти наверняка соседняя вкладка, которая
 * обновлялась в то же мгновение, а не вор: ей отвечаем 409 без нового токена,
 * клиент повторяет запрос уже с новой кукой. Вор в этом окне тоже получает
 * только 409.
 */
const REFRESH_REUSE_GRACE_MS = 10_000

export const refresh = async (rawToken: string, userAgent?: string): Promise<Session> => {
  const tokenHash = hashRefreshToken(rawToken)
  const consumed = await repo.consumeRefreshToken(tokenHash)
  const stored = await repo.findRefreshToken(tokenHash)

  if (consumed && stored) return issueSession(stored.user, userAgent)

  if (!stored) throw new UnauthorizedError('Сессия не найдена, войдите заново')

  if (stored.revokedAt && Date.now() - stored.revokedAt.getTime() < REFRESH_REUSE_GRACE_MS) {
    throw new ConflictError('Сессия уже обновлена, повторите запрос')
  }

  if (stored.revokedAt) {
    logger.warn({ userId: stored.userId }, 'Повторное использование отозванного refresh-токена')
    await repo.revokeAllUserTokens(stored.userId)
    throw new UnauthorizedError('Сессия была завершена. Войдите заново')
  }

  throw new UnauthorizedError('Сессия истекла, войдите заново')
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
