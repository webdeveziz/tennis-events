import { createHash, randomBytes } from 'node:crypto'
import { SignJWT, jwtVerify } from 'jose'
import type { UserRole } from '@tennis/shared'
import { env } from '../config/env.js'
import { UnauthorizedError } from '../errors/AppError.js'

/**
 * Токены доступа.
 *
 * Схема «access + refresh» — стандартная для веб-приложений. Коротко,
 * зачем именно две штуки:
 *
 *  ACCESS-токен  — JWT, живёт 15 минут. Браузер шлёт его в заголовке
 *                  Authorization к каждому запросу. Сервер проверяет
 *                  подпись и не ходит в базу — это быстро. Платой за
 *                  скорость является то, что отозвать такой токен нельзя,
 *                  поэтому он и живёт недолго.
 *
 *  REFRESH-токен — случайная строка, живёт 30 дней, лежит в httpOnly-куке.
 *                  Нужен только чтобы выписать новый access. Хранится в
 *                  базе ХЕШЕМ: если база утечёт, войти по ней не выйдет.
 *                  Любой refresh можно отозвать — пометить revokedAt.
 *
 * Почему refresh именно в httpOnly-куке: такую куку нельзя прочитать из
 * JavaScript, поэтому XSS на странице не уносит долгоживущий доступ.
 * Access-токен живёт в памяти вкладки и исчезает при закрытии.
 */

const secret = new TextEncoder().encode(env.JWT_SECRET)
const ISSUER = 'tennis-events'

export interface AccessTokenPayload {
  sub: string
  role: UserRole
}

export const signAccessToken = async (payload: AccessTokenPayload): Promise<string> =>
  new SignJWT({ role: payload.role })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.sub)
    .setIssuer(ISSUER)
    .setIssuedAt()
    .setExpirationTime(env.ACCESS_TOKEN_TTL)
    .sign(secret)

export const verifyAccessToken = async (token: string): Promise<AccessTokenPayload> => {
  try {
    const { payload } = await jwtVerify(token, secret, { issuer: ISSUER })

    if (!payload.sub || typeof payload.role !== 'string') {
      throw new UnauthorizedError('Токен повреждён')
    }

    return { sub: payload.sub, role: payload.role as UserRole }
  } catch (error) {
    if (error instanceof UnauthorizedError) throw error
    // Истёк, подделан, не того формата — для клиента это всё одно и то же.
    throw new UnauthorizedError('Сессия истекла, войдите заново')
  }
}

/**
 * Refresh-токен: в куку уходит `raw`, в базу — `hash`.
 * Сам raw мы нигде не сохраняем, поэтому восстановить его невозможно.
 */
export const createRefreshToken = (): { raw: string; hash: string } => {
  const raw = randomBytes(48).toString('base64url')
  return { raw, hash: hashRefreshToken(raw) }
}

export const hashRefreshToken = (raw: string): string =>
  createHash('sha256').update(raw).digest('hex')

/**
 * Одноразовый токен для ссылки в письме (подтверждение почты). Устроен как
 * refresh-токен: ссылка несёт `raw`, база хранит только `hash`.
 */
export const createLinkToken = (): { raw: string; hash: string } => {
  const raw = randomBytes(32).toString('base64url')
  return { raw, hash: hashLinkToken(raw) }
}

export const hashLinkToken = (raw: string): string => createHash('sha256').update(raw).digest('hex')

export const refreshTokenExpiry = (): Date =>
  new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000)

/** Имя куки с refresh-токеном. */
export const REFRESH_COOKIE = 'te_refresh'

/**
 * Время жизни access-токена в СЕКУНДАХ.
 *
 * В env оно задано в человеческом виде ('15m'), потому что так его читает
 * jose. Клиенту же в ответе нужно число: по нему фронтенд понимает, когда
 * пора сходить за новым токеном, не дожидаясь первой же 401-й.
 */
const parseTtlSeconds = (ttl: string): number => {
  const match = /^(\d+)([smhd])$/.exec(ttl.trim())
  if (!match) return 900

  const amount = Number(match[1])
  const unit = match[2] as 's' | 'm' | 'h' | 'd'
  const multiplier = { s: 1, m: 60, h: 3600, d: 86400 }[unit]

  return amount * multiplier
}

export const ACCESS_TOKEN_TTL_SECONDS = parseTtlSeconds(env.ACCESS_TOKEN_TTL)
