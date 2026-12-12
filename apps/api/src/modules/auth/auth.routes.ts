import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { requireAuth } from '../../middleware/auth.js'
import * as controller from './auth.controller.js'

/**
 * Маршруты домена auth.
 *
 * Файл отвечает на один вопрос: какой адрес, каким методом, через какие
 * middleware и в какой обработчик. Ни логики, ни обращений к базе здесь нет —
 * по этому файлу должно быть видно карту домена целиком.
 */

/**
 * Отдельный, более жёсткий лимит на вход и регистрацию.
 *
 * Общий лимит из app.ts (300 запросов за 15 минут) для подбора пароля
 * слишком щедрый: это 300 попыток. Здесь — 10 попыток за 15 минут с
 * одного адреса, причём удачные входы не считаются: человек, который
 * просто перелогинился несколько раз, в лимит не упрётся.
 */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    error: {
      code: 'too_many_requests',
      message: 'Слишком много попыток входа. Попробуйте через 15 минут',
    },
  },
})

export const authRoutes = Router()

authRoutes.post('/register', authLimiter, controller.register)
authRoutes.post('/login', authLimiter, controller.login)

/** Обновление сессии: токен приходит httpOnly-кукой, тело запроса пустое. */
authRoutes.post('/refresh', controller.refresh)
authRoutes.post('/logout', controller.logout)

/**
 * Подтверждение почты по ссылке из письма. Вход не нужен: токен из ссылки сам
 * по себе доказывает владение почтой. Лимит — от перебора токенов.
 */
authRoutes.post('/verify-email', authLimiter, controller.verifyEmail)

/** Всё, что ниже, требует действующего access-токена. */
authRoutes.post('/logout-all', requireAuth, controller.logoutEverywhere)
authRoutes.get('/me', requireAuth, controller.me)
authRoutes.patch('/me', requireAuth, controller.updateProfile)
/** «Отправить письмо ещё раз». Чаще раза в минуту не даёт сервис. */
authRoutes.post('/verify-email/resend', requireAuth, controller.resendVerificationEmail)
