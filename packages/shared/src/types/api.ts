import type {
  BookingStatus,
  EventFormat,
  EventStatus,
  NotificationType,
  PaymentMethod,
  PaymentMode,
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
  /** Подтвердил ли почту по ссылке из письма. Не подтвердил — сайтом пользоваться можно, интерфейс напоминает. */
  emailVerified: boolean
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
  /** Где платить: на сайте или на месте администратору. */
  paymentMode: PaymentMode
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
    /**
     * Сколько стоит участие по этой брони, копейки: цена при записи или
     * текущая, что меньше. Может быть меньше цены события.
     */
    priceKopecks: number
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
  /**
   * Сколько стоит участие по этой брони, копейки: цена при записи или
   * текущая цена события, что меньше. При оплате на месте — сумма для
   * администратора.
   */
  priceKopecks: number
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
  /** Сколько стоит участие по этой брони, копейки — сумма, которую берёт администратор. */
  priceKopecks: number
  /** Оплачено на сайте: отмечать оплату на месте у такой брони незачем. */
  paidOnline: boolean
  /** Когда организатор отметил, что деньги получены на месте. Не отмечено — null. */
  onsitePaidAt: string | null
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

/**
 * Подробности уведомления — всё, что нужно для текста и ссылки. Набор полей
 * зависит от типа: у места из очереди есть срок оплаты, у возврата — сумма.
 * Название события хранится копией: если событие потом переименуют,
 * уведомление останется таким, каким его получили.
 */
export interface NotificationData {
  bookingId?: string
  eventId?: string
  eventTitle?: string
  eventStartsAt?: string
  /** Для seat_offered и payment_reminder — до какого момента оплатить. */
  paymentDueAt?: string
  /** Для seat_offered — место сразу закреплено, платить не нужно (бесплатное событие). */
  confirmed?: boolean
  /** Для payment_succeeded и refund_succeeded — сколько, в копейках. */
  amountKopecks?: number
}

export interface NotificationDto {
  id: string
  type: NotificationType
  data: NotificationData
  createdAt: string
  /** null — не прочитано. */
  readAt: string | null
}

export interface NotificationList {
  items: NotificationDto[]
  /** Непрочитанных всего, а не только в этой выдаче. */
  unreadCount: number
}
