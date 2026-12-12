import type { Request, RequestHandler, Response } from 'express'
import {
  loginSchema,
  registerSchema,
  updateProfileSchema,
  verifyEmailSchema,
  type AuthResponse,
} from '@tennis/shared'
import { isProduction } from '../../config/env.js'
import { env } from '../../config/env.js'
import { UnauthorizedError } from '../../errors/AppError.js'
import { REFRESH_COOKIE } from '../../lib/tokens.js'
import * as service from './auth.service.js'

/**
 * HTTP-слой домена auth.
 *
 * Обязанности контроллера ровно три:
 *   1. разобрать и проверить вход (Zod-схемой из @tennis/shared);
 *   2. позвать сервис;
 *   3. превратить результат в HTTP-ответ: код, тело, куки.
 *
 * Логики здесь нет. Если в контроллере появилось `if` про бизнес-правила —
 * оно должно было оказаться в сервисе.
 *
 * Про try/catch: в Express 5 ошибка из async-обработчика сама доходит до
 * общего обработчика ошибок, поэтому оборачивать каждый метод не нужно.
 */

/**
 * Параметры куки с refresh-токеном.
 *
 *  httpOnly — куку не видно из JavaScript, поэтому XSS её не украдёт;
 *  sameSite — браузер не пошлёт её с чужого сайта, это защита от CSRF;
 *  secure   — только по HTTPS; на localhost выключено, иначе кука не встанет;
 *  path     — кука уходит только на маршруты обновления сессии, а не в каждый
 *             запрос к API.
 */
const refreshCookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: isProduction,
  path: '/api/auth',
  maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
} as const

/** Один и тот же ответ на регистрацию, вход и обновление сессии. */
const sendSession = (res: Response, session: service.Session, status = 200): void => {
  res.cookie(REFRESH_COOKIE, session.refreshToken, refreshCookieOptions)

  const body: AuthResponse = {
    user: session.user,
    accessToken: session.accessToken,
    expiresIn: session.expiresIn,
  }

  res.status(status).json(body)
}

/** Модель устройства — только для того, чтобы человек узнал свою сессию в списке. */
const userAgentOf = (req: Request): string | undefined => req.headers['user-agent']?.slice(0, 200)

export const register: RequestHandler = async (req, res) => {
  const input = registerSchema.parse(req.body)
  const session = await service.register(input, userAgentOf(req))

  sendSession(res, session, 201)
}

export const login: RequestHandler = async (req, res) => {
  const input = loginSchema.parse(req.body)
  const session = await service.login(input, userAgentOf(req))

  sendSession(res, session)
}

export const refresh: RequestHandler = async (req, res) => {
  const raw = req.cookies?.[REFRESH_COOKIE] as string | undefined
  if (!raw) throw new UnauthorizedError('Сессия не найдена, войдите заново')

  const session = await service.refresh(raw, userAgentOf(req))

  sendSession(res, session)
}

export const logout: RequestHandler = async (req, res) => {
  await service.logout(req.cookies?.[REFRESH_COOKIE] as string | undefined)

  res.clearCookie(REFRESH_COOKIE, refreshCookieOptions)
  res.status(204).end()
}

export const logoutEverywhere: RequestHandler = async (req, res) => {
  await service.logoutEverywhere(req.user!.id)

  res.clearCookie(REFRESH_COOKIE, refreshCookieOptions)
  res.status(204).end()
}

export const me: RequestHandler = async (req, res) => {
  res.json(await service.getProfile(req.user!.id))
}

export const updateProfile: RequestHandler = async (req, res) => {
  const input = updateProfileSchema.parse(req.body)

  res.json(await service.updateProfile(req.user!.id, input))
}

/** Переход по ссылке из письма. Отвечает текущим профилем — с подтверждённой почтой. */
export const verifyEmail: RequestHandler = async (req, res) => {
  const input = verifyEmailSchema.parse(req.body)

  res.json(await service.verifyEmail(input.token))
}

export const resendVerificationEmail: RequestHandler = async (req, res) => {
  await service.resendVerificationEmail(req.user!.id)

  res.status(204).end()
}
