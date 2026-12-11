import express from 'express'
import helmet from 'helmet'
import cors from 'cors'
import compression from 'compression'
import cookieParser from 'cookie-parser'
import { pinoHttp } from 'pino-http'
import rateLimit from 'express-rate-limit'

import { env } from './config/env.js'
import { logger } from './lib/logger.js'
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js'
import { prisma } from './db/prisma.js'
import { authRoutes } from './modules/auth/index.js'
import { eventRoutes } from './modules/events/index.js'
import { bookingRoutes } from './modules/bookings/index.js'
import { paymentRoutes } from './modules/payments/index.js'
import { notificationRoutes } from './modules/notifications/index.js'

/**
 * Сборка Express-приложения.
 *
 * Порядок здесь имеет значение: Express выполняет middleware сверху вниз,
 * по очереди. Поэтому разбор куки обязан стоять раньше маршрутов, которые
 * их читают, а обработчик ошибок — в самом конце, после всего.
 *
 * Отдельный файл от server.ts сделан сознательно: тут приложение только
 * СОБИРАЕТСЯ, но не слушает порт. Благодаря этому его можно целиком
 * поднять в тесте и дёргать запросами, не занимая сеть.
 */

export const createApp = () => {
  const app = express()

  /**
   * За прокси (nginx, облачный балансировщик) настоящий IP клиента лежит
   * в заголовке X-Forwarded-For. Без этой строки все пользователи выглядят
   * как один IP, и ограничитель частоты запросов блокирует всех разом.
   */
  app.set('trust proxy', 1)

  /** Набор защитных HTTP-заголовков: запрет встраивания в iframe, XSS-политики и прочее. */
  app.use(helmet())

  /**
   * CORS. Браузер по умолчанию запрещает странице с одного адреса ходить
   * на другой. Фронтенд живёт на :5173, API на :4000 — это разные адреса,
   * поэтому разрешаем явно. `credentials: true` обязательно, иначе браузер
   * не пошлёт httpOnly-куку с refresh-токеном.
   */
  app.use(
    cors({
      origin: env.CORS_ORIGIN,
      credentials: true,
    }),
  )

  app.use(compression())
  app.use(cookieParser())

  /**
   * Разбор JSON-тела. Лимит нужен, чтобы запрос на сотню мегабайт не
   * съел память процесса.
   *
   * verify сохраняет СЫРОЕ тело: подпись вебхука от платёжного провайдера
   * считается по исходным байтам, а после JSON.parse их уже не восстановить.
   */
  app.use(
    express.json({
      limit: '256kb',
      verify: (req, _res, buf) => {
        ;(req as express.Request & { rawBody?: Buffer }).rawBody = buf
      },
    }),
  )

  app.use(pinoHttp({ logger }))

  /**
   * Общий ограничитель: 300 запросов за 15 минут с одного IP.
   *
   * Вебхук платёжного провайдера из-под него выведен: все уведомления
   * провайдера идут с нескольких его адресов, и в горячий вечер они
   * упёрлись бы в лимит. Отказ вебхуку — это оплата, которая дошла до
   * нас с опозданием. Подделать вебхук массовой рассылкой всё равно
   * нельзя: его тело ничего не решает, статус переспрашивается у провайдера.
   */
  app.use(
    rateLimit({
      skip: (req) => req.path === '/api/payments/webhook',
      windowMs: 15 * 60 * 1000,
      limit: 300,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      message: { error: { code: 'too_many_requests', message: 'Слишком много запросов' } },
    }),
  )

  /** Проверка живости — для мониторинга и для деплоя. */
  app.get('/api/health', async (_req, res) => {
    // SELECT 1 проверяет не только процесс, но и что база отвечает.
    await prisma.$queryRaw`SELECT 1`
    res.json({ status: 'ok', uptime: process.uptime() })
  })

  app.use('/api/auth', authRoutes)
  app.use('/api/events', eventRoutes)
  app.use('/api/bookings', bookingRoutes)

  app.use('/api/payments', paymentRoutes)
  app.use('/api/notifications', notificationRoutes)

  /** Эти двое всегда последние и именно в таком порядке. */
  app.use(notFoundHandler)
  app.use(errorHandler)

  return app
}
