import type { AuthResponse, CurrentUser, LoginInput, RegisterInput } from '@tennis/shared'
import { ServiceCore } from '../core/ServiceCore'

/**
 * Вход, выход, текущий пользователь.
 *
 * Токен сервис кладёт в сессию сам: стор получает только пользователя и
 * об access-токене не знает вообще. Так токен не попадёт ни в
 * наблюдаемое состояние, ни в инструменты разработчика MobX.
 */
export class AuthService extends ServiceCore {
  async login(input: LoginInput): Promise<CurrentUser> {
    const response = await this.post<AuthResponse>('/auth/login', input)
    this.session.setAccessToken(response.accessToken)
    return response.user
  }

  /** Регистрация. Сервер сразу открывает сессию — как после входа. */
  async register(input: RegisterInput): Promise<CurrentUser> {
    const response = await this.post<AuthResponse>('/auth/register', input)
    this.session.setAccessToken(response.accessToken)
    return response.user
  }

  /** Переход по ссылке из письма. Сервер отвечает профилем с подтверждённой почтой. */
  verifyEmail(token: string): Promise<CurrentUser> {
    return this.post<CurrentUser>('/auth/verify-email', { token })
  }

  /** Отправить письмо со ссылкой ещё раз. */
  resendVerificationEmail(): Promise<void> {
    return this.post<void>('/auth/verify-email/resend')
  }

  /** Восстановить сессию после перезагрузки страницы по refresh-куке. */
  async restore(): Promise<CurrentUser | null> {
    const response = await this.session.refresh()
    return response?.user ?? null
  }

  async logout(): Promise<void> {
    try {
      await this.post<void>('/auth/logout')
    } finally {
      // Даже если сервер не ответил, в этой вкладке пользователь вышел.
      this.session.setAccessToken(null)
    }
  }
}
