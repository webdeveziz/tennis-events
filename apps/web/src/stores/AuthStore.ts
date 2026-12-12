import { makeAutoObservable, runInAction } from 'mobx'
import type { CurrentUser, LoginInput, RegisterInput } from '@tennis/shared'
import type { Services } from '@/services'
import { ApiRequestError } from '@/services'
import type { RootStore } from './RootStore'

/**
 * Кто сейчас пользуется приложением.
 *
 * `unknown` — особое состояние первых миллисекунд после загрузки: токена
 * в памяти ещё нет, и неизвестно, вошёл ли пользователь раньше. Пока
 * сессия не восстановлена, интерфейс не должен решать, показывать ли
 * кнопку «Войти», — иначе вошедший пользователь увидит её на мгновение.
 */
export type AuthStatus = 'unknown' | 'anonymous' | 'authenticated'

export class AuthStore {
  user: CurrentUser | null = null
  status: AuthStatus = 'unknown'

  loginPending = false
  loginError: ApiRequestError | null = null

  registerPending = false
  registerError: ApiRequestError | null = null

  /** Переход по ссылке из письма: идёт, удался или нет. */
  verifyStatus: 'idle' | 'loading' | 'success' | 'error' = 'idle'
  verifyError: ApiRequestError | null = null

  /** «Отправить письмо ещё раз»: отправка идёт, отправлено, ошибка. */
  resendPending = false
  resendSent = false
  resendError: ApiRequestError | null = null

  constructor(
    readonly root: RootStore,
    private readonly service: Services['auth'],
  ) {
    makeAutoObservable<this, 'service'>(this, { root: false, service: false })
  }

  get isAuthenticated(): boolean {
    return this.status === 'authenticated'
  }

  /** Вошёл, но почту ещё не подтвердил — интерфейс напоминает. */
  get needsEmailVerification(): boolean {
    return this.user !== null && !this.user.emailVerified
  }

  /**
   * Может ли создавать события. Только для показа кабинета: права проверяет
   * сервер, и спрятанная кнопка от чужих событий не защищает.
   */
  get isOrganizer(): boolean {
    return this.user?.role === 'organizer' || this.user?.role === 'admin'
  }

  get isResolved(): boolean {
    return this.status !== 'unknown'
  }

  /** Вызывается один раз при старте приложения (из app/). */
  async restoreSession(): Promise<void> {
    const user = await this.service.restore()

    runInAction(() => {
      this.setUser(user)
    })
  }

  /** Возвращает true при успехе — экрану нужно знать, уходить ли со страницы входа. */
  async login(input: LoginInput): Promise<boolean> {
    this.loginPending = true
    this.loginError = null

    try {
      const user = await this.service.login(input)
      runInAction(() => {
        this.setUser(user)
      })
      return true
    } catch (error) {
      runInAction(() => {
        this.loginError = ApiRequestError.from(error)
      })
      return false
    } finally {
      runInAction(() => {
        this.loginPending = false
      })
    }
  }

  /** Возвращает true при успехе: после регистрации пользователь уже вошёл. */
  async register(input: RegisterInput): Promise<boolean> {
    this.registerPending = true
    this.registerError = null

    try {
      const user = await this.service.register(input)
      runInAction(() => {
        this.setUser(user)
      })
      return true
    } catch (error) {
      runInAction(() => {
        this.registerError = ApiRequestError.from(error)
      })
      return false
    } finally {
      runInAction(() => {
        this.registerPending = false
      })
    }
  }

  /**
   * Подтвердить почту токеном из ссылки. Ссылку могли открыть и без входа
   * (на другом устройстве) — тогда обновлять некого. Если же вошёл тот самый
   * пользователь, его профиль сразу становится подтверждённым и напоминание
   * пропадает.
   */
  async verifyEmail(token: string): Promise<void> {
    this.verifyStatus = 'loading'
    this.verifyError = null

    try {
      const verified = await this.service.verifyEmail(token)
      runInAction(() => {
        if (this.user?.id === verified.id) this.user = verified
        this.verifyStatus = 'success'
      })
    } catch (error) {
      runInAction(() => {
        this.verifyError = ApiRequestError.from(error)
        this.verifyStatus = 'error'
      })
    }
  }

  async resendVerificationEmail(): Promise<void> {
    this.resendPending = true
    this.resendError = null

    try {
      await this.service.resendVerificationEmail()
      runInAction(() => {
        this.resendSent = true
      })
    } catch (error) {
      runInAction(() => {
        this.resendError = ApiRequestError.from(error)
      })
    } finally {
      runInAction(() => {
        this.resendPending = false
      })
    }
  }

  async logout(): Promise<void> {
    try {
      await this.service.logout()
    } finally {
      runInAction(() => {
        this.setUser(null)
      })
    }
  }

  /** Сессия кончилась сама: refresh-кука истекла или отозвана с другого устройства. */
  handleSessionExpired(): void {
    this.setUser(null)
  }

  resetLoginError(): void {
    this.loginError = null
  }

  resetRegisterError(): void {
    this.registerError = null
  }

  private setUser(user: CurrentUser | null): void {
    // Другой пользователь — состояние «письмо отправлено» прошлого не касается.
    if (user?.id !== this.user?.id) {
      this.resendSent = false
      this.resendError = null
    }
    this.user = user
    this.status = user ? 'authenticated' : 'anonymous'
  }
}
