import type {
  BookingStatus,
  EventFormat,
  EventStatus,
  PaymentMethod,
  PaymentStatus,
  PlayerLevel,
  UserRole,
} from '../domain/enums.js'
import type { Coordinates } from '../schemas/event.js'

/**
 * Формы ответов API.
 *
 * Это контракт: бэкенд обязан отдавать ровно это, фронтенд вправе на это
 * рассчитывать. Сущности базы (модели Prisma) наружу не отдаются никогда —
 * репозиторий отображает их в эти типы.
 *
 * Все даты — строки ISO-8601 в UTC. Разбор в Date — забота клиента.
 * Все суммы — копейки, целыми числами.
 */

export interface ApiError {
  error: {
    code: string
    message: string
    /** Ошибки по полям формы: имя поля → сообщение. */
    fields?: Record<string, string>
  }
}

export interface Paginated<T> {
  items: T[]
  page: number
  perPage: number
  total: number
  totalPages: number
}

export interface PublicUser {
  id: string
  displayName: string
  avatarUrl: string | null
  level: PlayerLevel
  rating: number
}

export interface CurrentUser extends PublicUser {
  email: string
  phone: string | null
  role: UserRole
  createdAt: string
}

export interface VenueDto {
  name: string
  address: string
  coordinates: Coordinates
}

export interface EventListItem {
  id: string
  title: string
  startsAt: string
  durationMinutes: number
  venue: VenueDto
  priceKopecks: number
  maxPlayers: number
  /** Сколько мест занято сейчас. Считается сервером, клиент не вычисляет. */
  takenSeats: number
  level: PlayerLevel
  format: EventFormat
  status: EventStatus
  coverUrl: string | null
}

export interface EventDetail extends EventListItem {
  description: string
  organizer: PublicUser
  participants: PublicUser[]
  /** Заполняется только для авторизованного пользователя. */
  viewerBooking: { id: string; status: BookingStatus } | null
}

export interface PriceBreakdownDto {
  base: number
  commission: number
  total: number
  method: PaymentMethod
}

export interface PaymentMethodOption {
  method: PaymentMethod
  /** Комиссия в базисных пунктах: 300 = 3%. */
  commissionBps: number
  available: boolean
}

export interface BookingDto {
  id: string
  status: BookingStatus
  event: EventListItem
  createdAt: string
  notes: string | null
  payment: PaymentDto | null
}

export interface PaymentDto {
  id: string
  status: PaymentStatus
  method: PaymentMethod
  breakdown: PriceBreakdownDto
  /** Адрес платёжной страницы провайдера. Появляется после старта оплаты. */
  confirmationUrl: string | null
  createdAt: string
}

export interface AuthResponse {
  user: CurrentUser
  /** Access-токен короткоживущий; refresh приходит httpOnly-кукой и в теле не передаётся. */
  accessToken: string
  expiresIn: number
}
