import { API_BASE_URL } from '@/config/constants'
import { ApiRequestError, toApiRequestError } from './ApiRequestError'
import type { ApiSession } from './ApiSession'

/**
 * Базовый класс всех сервисов: общее для любого запроса к API.
 *
 *  - базовый адрес и JSON;
 *  - заголовок Authorization с access-токеном;
 *  - `credentials: 'include'` — чтобы браузер слал refresh-куку;
 *  - разбор ошибок в `ApiRequestError`;
 *  - тихое обновление токена при 401 и один повтор запроса;
 *  - отмена через AbortSignal.
 *
 * Наследник описывает только свой домен: адрес, метод, типы.
 */

export type QueryValue = string | number | boolean | undefined | null
export type Query = Record<string, QueryValue>

interface RequestOptions {
  query?: Query | undefined
  body?: unknown
  signal?: AbortSignal | undefined
}

/** Пустые значения в адрес не попадают: `?level=` сервер прочёл бы как пустую строку. */
const buildQuery = (query: Query | undefined): string => {
  if (!query) return ''

  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue
    params.set(key, String(value))
  }

  const text = params.toString()
  return text ? `?${text}` : ''
}

export abstract class ServiceCore {
  constructor(protected readonly session: ApiSession) {}

  protected get<T>(path: string, query?: Query, signal?: AbortSignal): Promise<T> {
    return this.request<T>('GET', path, { query, signal })
  }

  protected post<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
    return this.request<T>('POST', path, { body, signal })
  }

  protected patch<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
    return this.request<T>('PATCH', path, { body, signal })
  }

  private async request<T>(
    method: string,
    path: string,
    options: RequestOptions,
    isRetry = false,
  ): Promise<T> {
    const response = await this.send(method, path, options)

    /**
     * 401 на обычном запросе — скорее всего, истёк access-токен. Пробуем
     * обновить сессию и повторить запрос один раз. Запросы к /auth/*
     * не повторяем: 401 на входе означает неверный пароль, а не протухший
     * токен.
     */
    if (response.status === 401 && !isRetry && !path.startsWith('/auth/')) {
      const refreshed = await this.session.refresh()
      if (refreshed) return this.request<T>(method, path, options, true)
      this.session.expire()
    }

    return this.parse<T>(response)
  }

  private async send(method: string, path: string, options: RequestOptions): Promise<Response> {
    const headers: Record<string, string> = {}
    const token = this.session.getAccessToken()
    if (token) headers.Authorization = `Bearer ${token}`
    if (options.body !== undefined) headers['Content-Type'] = 'application/json'

    try {
      return await fetch(`${API_BASE_URL}${path}${buildQuery(options.query)}`, {
        method,
        headers,
        credentials: 'include',
        body: options.body === undefined ? undefined : JSON.stringify(options.body),
        signal: options.signal ?? null,
      })
    } catch (error) {
      // Отмену пробрасываем как есть: вызывающий код отличает её по имени.
      if (error instanceof DOMException && error.name === 'AbortError') throw error
      throw ApiRequestError.network()
    }
  }

  private async parse<T>(response: Response): Promise<T> {
    if (response.status === 204) return undefined as T

    const body: unknown = await response.json().catch(() => null)

    if (!response.ok) throw toApiRequestError(response.status, body)
    if (body === null) throw ApiRequestError.unexpected(response.status)

    return body as T
  }
}

/** Отменённый запрос — не ошибка, а нормальная часть жизни экрана. */
export const isAbortError = (error: unknown): boolean =>
  error instanceof DOMException && error.name === 'AbortError'
