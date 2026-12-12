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

  constructor(
    readonly root: RootStore,
    private readonly service: Services['auth'],
  ) {
    makeAutoObservable<this, 'service'>(this, { root: false, service: false })
  }

  get isAuthenticated(): boolean {
    return this.status === 'authenticated'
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
    this.user = user
    this.status = user ? 'authenticated' : 'anonymous'
  }
}
