import type { ApiError } from '@tennis/shared'

/**
 * Ошибка запроса к API.
 *
 * Сервер всегда отвечает ошибкой одной формы (`ApiError` из shared), и
 * здесь она превращается в обычное исключение. Наверх уходит `code` —
 * машинный признак, по которому интерфейс выбирает текст из словаря, — и
 * `fields`, чтобы форма подсветила конкретные поля.
 *
 * Сетевой сбой (сервер не ответил вовсе) — тоже эта ошибка, со статусом 0
 * и кодом `network_error`: вызывающему коду не нужно различать два вида
 * исключений.
 */
export class ApiRequestError extends Error {
  readonly status: number
  readonly code: string
  readonly fields: Record<string, string>

  constructor(status: number, body: ApiError['error']) {
    super(body.message)
    this.name = 'ApiRequestError'
    this.status = status
    this.code = body.code
    this.fields = body.fields ?? {}
  }

  /** Привести любое пойманное исключение к ошибке API — для `catch` в сторах. */
  static from(error: unknown): ApiRequestError {
    return error instanceof ApiRequestError ? error : ApiRequestError.network()
  }

  static network(): ApiRequestError {
    return new ApiRequestError(0, { code: 'network_error', message: 'Network error' })
  }

  /** Ответ пришёл, но не в нашем формате — например, HTML от прокси. */
  static unexpected(status: number): ApiRequestError {
    return new ApiRequestError(status, {
      code: 'unexpected_response',
      message: 'Unexpected response',
    })
  }
}

const isApiErrorBody = (value: unknown): value is ApiError =>
  typeof value === 'object' &&
  value !== null &&
  'error' in value &&
  typeof (value as ApiError).error?.code === 'string'

export const toApiRequestError = (status: number, body: unknown): ApiRequestError =>
  isApiErrorBody(body)
    ? new ApiRequestError(status, body.error)
    : ApiRequestError.unexpected(status)
