import pino from 'pino'
import { isDevelopment, isProduction } from '../config/env.js'

/**
 * Логи.
 *
 * console.log в сервере плох тем, что его нельзя ни отфильтровать по
 * уровню, ни разобрать машиной. pino пишет каждую запись одной строкой
 * JSON — такие логи умеет читать любая система сбора (Loki, Datadog,
 * CloudWatch), и по ним можно искать: «покажи все ошибки на /api/bookings
 * за последний час».
 *
 * В разработке читать JSON глазами неудобно, поэтому через pino-pretty
 * он раскрашивается в человеческий вид.
 */

export const logger = pino({
  level: isProduction ? 'info' : 'debug',
  ...(isDevelopment
    ? {
        transport: {
          target: 'pino-pretty',
          options: { colorize: true, translateTime: 'HH:MM:ss', ignore: 'pid,hostname' },
        },
      }
    : {}),
  /**
   * Чтобы в логи случайно не утекли пароли и токены — pino вырезает эти
   * пути из любого объекта, который в него попадёт.
   */
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'res.headers["set-cookie"]',
      '*.password',
      '*.passwordHash',
      '*.token',
      '*.accessToken',
    ],
    censor: '[скрыто]',
  },
})
