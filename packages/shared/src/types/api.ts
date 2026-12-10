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
  viewerBooking: {
    id: string
    status: BookingStatus
    /** До какого момента оплатить — только у `pending`, иначе null. */
    paymentDueAt: string | null
  } | null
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
  /** Принимает ли этот способ подключённый платёжный провайдер. */
  available: boolean
  /**
   * Готовый расчёт суммы для этого способа. Клиент показывает его как есть
   * и ничего не пересчитывает: процент из `commissionBps` — для подписи,
   * а не для арифметики.
   */
  breakdown: PriceBreakdownDto
}

/** Ответ на «сколько я заплачу» — по всем способам сразу. */
export interface PaymentQuote {
  bookingId: string
  options: PaymentMethodOption[]
}

export interface BookingDto {
  id: string
  status: BookingStatus
  event: EventListItem
  createdAt: string
  notes: string | null
  /**
   * Место в очереди, начиная с 1. Заполняется только у брони со статусом
   * `waitlisted` — у остальных null.
   */
  waitlistPosition: number | null
  /**
   * До какого момента оплатить. Заполняется только у брони `pending` — у
   * остальных null. Не оплатил вовремя — бронь отменяется с причиной
   * `PAYMENT_EXPIRED_REASON`, место уходит следующему в очереди.
   */
  paymentDueAt: string | null
  /** Когда и почему бронь отменили. У действующей брони — null. */
  cancelledAt: string | null
  cancelledReason: string | null
  payment: PaymentDto | null
}

/**
 * Строка списка записавшихся — то, что видит организатор события.
 *
 * Это не то же самое, что `BookingDto`: там бронь показывается игроку и
 * несёт в себе событие, здесь событие уже известно, зато нужен контакт
 * участника. Телефон отдаётся только организатору этого события и
 * администратору — в публичной карточке события его нет.
 */
export interface EventBookingDto {
  id: string
  status: BookingStatus
  user: PublicUser
  contactPhone: string | null
  notes: string | null
  waitlistPosition: number | null
  createdAt: string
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
