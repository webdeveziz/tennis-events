/**
 * Ошибки приложения.
 *
 * Зачем отдельные классы вместо того, чтобы прямо в сервисе писать
 * `res.status(404).send(...)`.
 *
 * Сервис не должен знать, что его вызвали по HTTP. Сегодня бронь создаётся
 * из обработчика запроса, завтра — из консольного скрипта или из обработчика
 * очереди, где никакого `res` нет. Поэтому сервис бросает ошибку, описывающую
 * СУТЬ проблемы («события нет», «мест нет»), а превращением её в HTTP-код
 * занимается один общий обработчик в middleware/errorHandler.ts.
 *
 * Поле `code` — машинное: по нему фронтенд решает, что показать
 * пользователю. `message` — человеческое, его можно показать как есть.
 */

export abstract class AppError extends Error {
  abstract readonly status: number
  abstract readonly code: string

  /** Ошибки по конкретным полям формы: имя поля → сообщение. */
  readonly fields?: Record<string, string>

  constructor(message: string, fields?: Record<string, string>) {
    super(message)
    this.name = new.target.name
    if (fields) this.fields = fields

    // Без этой строки instanceof ломается при компиляции в ES5-подобный код.
    Object.setPrototypeOf(this, new.target.prototype)
  }
}

/** 400 — запрос не прошёл проверку. */
export class ValidationError extends AppError {
  readonly status = 400
  readonly code = 'validation_error'
}

/** 401 — мы не знаем, кто это. Нужно войти. */
export class UnauthorizedError extends AppError {
  readonly status = 401
  readonly code = 'unauthorized'

  constructor(message = 'Нужно войти в систему') {
    super(message)
  }
}

/** 403 — знаем, кто это, но ему сюда нельзя. */
export class ForbiddenError extends AppError {
  readonly status = 403
  readonly code = 'forbidden'

  constructor(message = 'Недостаточно прав') {
    super(message)
  }
}

/** 404 — объекта нет (или он не виден этому пользователю). */
export class NotFoundError extends AppError {
  readonly status = 404
  readonly code = 'not_found'

  constructor(message = 'Не найдено') {
    super(message)
  }
}

/**
 * 409 — запрос корректен, но противоречит текущему состоянию.
 * Например: записаться на событие, где уже нет мест.
 */
export class ConflictError extends AppError {
  readonly status = 409
  readonly code = 'conflict'
}

/** 429 — слишком часто. */
export class TooManyRequestsError extends AppError {
  readonly status = 429
  readonly code = 'too_many_requests'

  constructor(message = 'Слишком много запросов, попробуйте позже') {
    super(message)
  }
}

/** 502 — сломался не мы, а внешний сервис (платёжный провайдер, почта). */
export class UpstreamError extends AppError {
  readonly status = 502
  readonly code = 'upstream_error'
}
