/**
 * Доменные перечисления.
 *
 * Значения совпадают с тем, что лежит в базе (Prisma enum) и ходит по API.
 * Подписи для интерфейса здесь не живут — они в словарях i18n на фронтенде,
 * иначе домен начинает зависеть от языка.
 */

export const USER_ROLES = ['player', 'organizer', 'admin'] as const
export type UserRole = (typeof USER_ROLES)[number]

export const PLAYER_LEVELS = ['beginner', 'intermediate', 'advanced'] as const
export type PlayerLevel = (typeof PLAYER_LEVELS)[number]

export const EVENT_FORMATS = ['american', 'round_robin', 'tournament'] as const
export type EventFormat = (typeof EVENT_FORMATS)[number]

export const EVENT_STATUSES = ['draft', 'published', 'cancelled', 'completed'] as const
export type EventStatus = (typeof EVENT_STATUSES)[number]

/**
 * Жизненный цикл брони.
 *
 * pending     создана, ждёт оплаты
 * paid        оплачена, место закреплено
 * waitlisted  мест не было, игрок в листе ожидания
 * cancelled   отменена игроком или организатором
 * refunded    деньги возвращены
 */
export const BOOKING_STATUSES = ['pending', 'paid', 'waitlisted', 'cancelled', 'refunded'] as const
export type BookingStatus = (typeof BOOKING_STATUSES)[number]

/**
 * Статус платежа. Меняется только по вебхуку от платёжного провайдера —
 * клиент не может перевести платёж в succeeded.
 */
export const PAYMENT_STATUSES = [
  'pending',
  'processing',
  'succeeded',
  'failed',
  'refunded',
] as const
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number]

export const PAYMENT_METHODS = ['card', 'sbp', 'yoomoney'] as const
export type PaymentMethod = (typeof PAYMENT_METHODS)[number]

/**
 * Как игрок платит за участие.
 *  - `online` — на сайте через платёжного провайдера, место держится до оплаты;
 *  - `onsite` — на месте, администратору площадки: место закрепляется сразу
 *    при записи, онлайн-оплата выключена.
 * Режим один на всю платформу и задаётся настройкой сервера (PAYMENT_MODE).
 */
export const PAYMENT_MODES = ['online', 'onsite'] as const
export type PaymentMode = (typeof PAYMENT_MODES)[number]

/** Статусы, при которых бронь занимает место в событии. */
export const SEAT_HOLDING_STATUSES: readonly BookingStatus[] = ['pending', 'paid']

/** Статусы, при которых бронь считается завершённой и место освобождено. */
export const RELEASED_STATUSES: readonly BookingStatus[] = ['cancelled', 'refunded']

/**
 * Причина отмены, которую ставит сама система, когда срок оплаты истёк.
 * Машинный код, а не текст: интерфейс показывает по нему свою фразу на
 * языке пользователя. Остальные причины отмены — свободный текст от людей.
 */
export const PAYMENT_EXPIRED_REASON = 'payment_expired'

/**
 * Причина, по которой система закрыла бронь, когда событие прошло: бронь так
 * и осталась неоплаченной или в листе ожидания. Машинный код — интерфейс
 * показывает по нему свою фразу.
 */
export const EVENT_COMPLETED_REASON = 'event_completed'

/**
 * О чём уведомление. Текст по типу собирает интерфейс (через i18n) и шаблон
 * письма на сервере — в базе хранится только тип и данные.
 *
 * seat_offered       место из листа ожидания досталось игроку
 * payment_reminder   срок оплаты скоро истечёт
 * payment_expired    срок оплаты истёк, бронь отменена
 * booking_cancelled  бронь отменил организатор или администратор
 * event_cancelled    событие отменено
 * payment_succeeded  оплата прошла, место закреплено
 * refund_succeeded   деньги вернулись
 */
export const NOTIFICATION_TYPES = [
  'seat_offered',
  'payment_reminder',
  'payment_expired',
  'booking_cancelled',
  'event_cancelled',
  'payment_succeeded',
  'refund_succeeded',
] as const
export type NotificationType = (typeof NOTIFICATION_TYPES)[number]
