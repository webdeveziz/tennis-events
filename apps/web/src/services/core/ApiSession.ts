import type { AuthResponse } from '@tennis/shared'
import { API_BASE_URL } from '@/config/constants'

/**
 * Сессия: access-токен и его обновление.
 *
 * Access-токен живёт ТОЛЬКО в памяти вкладки — не в localStorage. Туда
 * может дотянуться любой скрипт на странице, и XSS унёс бы токен. Из-за
 * этого после перезагрузки страницы токена нет, и приложение первым делом
 * просит новый по refresh-куке (её браузер шлёт сам, а JavaScript её не
 * видит вовсе).
 *
 * Токен живёт 15 минут, и рано или поздно сервер ответит 401. Тогда
 * `ServiceCore` просит сессию обновиться и повторяет запрос — пользователь
 * этого не замечает.
 */
export class ApiSession {
  private accessToken: string | null = null

  /**
   * Обновление, которое идёт прямо сейчас. Если пять запросов одновременно
   * получили 401, обновление должно случиться ОДНО: refresh-токен
   * одноразовый, и второй запрос с тем же токеном сервер сочтёт кражей и
   * завершит все сессии пользователя.
   */
  private pendingRefresh: Promise<AuthResponse | null> | null = null

  private readonly expiredListeners = new Set<() => void>()

  getAccessToken(): string | null {
    return this.accessToken
  }

  setAccessToken(token: string | null): void {
    this.accessToken = token
  }

  /** Обменять refresh-куку на новый access-токен. `null` — сессии нет. */
  refresh(): Promise<AuthResponse | null> {
    this.pendingRefresh ??= this.doRefresh().finally(() => {
      this.pendingRefresh = null
    })
    return this.pendingRefresh
  }

  /**
   * Подписаться на «сессия кончилась»: refresh-кука истекла или отозвана.
   * Сервис не знает, кто его слушает, — так он остаётся независимым от стора.
   */
  onExpired(listener: () => void): () => void {
    this.expiredListeners.add(listener)
    return () => this.expiredListeners.delete(listener)
  }

  expire(): void {
    this.accessToken = null
    this.expiredListeners.forEach((listener) => listener())
  }

  /**
   * 409 — соседняя вкладка обновила сессию в то же мгновение, и наш
   * refresh-токен уже заменён. Кука общая для всех вкладок, поэтому к
   * повтору в ней уже новый токен: один раз ждём и повторяем.
   */
  private async doRefresh(retryOnConflict = true): Promise<AuthResponse | null> {
    try {
      const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
      })
      if (response.status === 409 && retryOnConflict) {
        await new Promise((resolve) => setTimeout(resolve, 300))
        return this.doRefresh(false)
      }
      if (!response.ok) return null

      const body = (await response.json()) as AuthResponse
      this.accessToken = body.accessToken
      return body
    } catch {
      return null
    }
  }
}
