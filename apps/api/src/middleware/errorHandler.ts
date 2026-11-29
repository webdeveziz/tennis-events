import type { ErrorRequestHandler, RequestHandler } from 'express'
import { ZodError } from 'zod'
import { Prisma } from '@prisma/client'
import type { ApiError } from '@tennis/shared'
import { AppError } from '../errors/AppError.js'
import { isProduction } from '../config/env.js'
import { logger } from '../lib/logger.js'

/**
 * Единая обработка ошибок.
 *
 * Ключевая идея: ни один контроллер не формирует ответ об ошибке сам.
 * Сервис бросает исключение, Express ловит его и ведёт сюда, и уже здесь
 * оно один раз превращается в JSON нужной формы. Благодаря этому формат
 * ошибок на всём API одинаковый, и фронтенд может разбирать его в одном
 * месте.
 *
 * В Express 5 (в отличие от 4) ошибки из АСИНХРОННЫХ обработчиков
 * попадают сюда сами — оборачивать каждый хендлер в try/catch не нужно.
 */

/** 404 для несуществующего маршрута — ставится последним, после всех роутов. */
export const notFoundHandler: RequestHandler = (req, res) => {
  const body: ApiError = {
    error: {
      code: 'not_found',
      message: `Маршрут ${req.method} ${req.path} не существует`,
    },
  }
  res.status(404).json(body)
}

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  // 1. Наши собственные ошибки — у них уже есть код и статус.
  if (err instanceof AppError) {
    const body: ApiError = {
      error: {
        code: err.code,
        message: err.message,
        ...(err.fields ? { fields: err.fields } : {}),
      },
    }
    res.status(err.status).json(body)
    return
  }

  // 2. Ошибка валидации Zod — раскладываем по полям, чтобы форма на
  //    фронтенде могла подсветить конкретные инпуты.
  if (err instanceof ZodError) {
    const fields: Record<string, string> = {}
    for (const issue of err.issues) {
      const key = issue.path.join('.') || '_'
      fields[key] ??= issue.message
    }

    const body: ApiError = {
      error: { code: 'validation_error', message: 'Проверьте заполнение полей', fields },
    }
    res.status(400).json(body)
    return
  }

  // 3. Нарушение уникального индекса в базе. P2002 — это, например,
  //    попытка зарегистрировать уже занятый email.
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
    const target = Array.isArray(err.meta?.target) ? err.meta.target.join(', ') : 'значение'
    const body: ApiError = {
      error: { code: 'conflict', message: `Такое ${target} уже занято` },
    }
    res.status(409).json(body)
    return
  }

  // 4. Всё остальное — наша вина. Детали пишем в лог, наружу не отдаём:
  //    текст внутренней ошибки может раскрыть устройство системы.
  logger.error({ err, path: req.path, method: req.method }, 'Необработанная ошибка')

  const body: ApiError = {
    error: {
      code: 'internal_error',
      message: isProduction
        ? 'Внутренняя ошибка сервера'
        : err instanceof Error
          ? err.message
          : String(err),
    },
  }
  res.status(500).json(body)
}
