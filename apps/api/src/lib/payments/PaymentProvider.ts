import type { PaymentMethod, PaymentStatus } from '@tennis/shared'

/**
 * Платёжный провайдер — то, что умеет принимать деньги.
 *
 * Модуль платежей работает только с этим интерфейсом и не знает, кто за ним
 * стоит: ЮKassa, заглушка для разработки или завтра какой-нибудь другой
 * сервис. Поменять провайдера — значит написать ещё один класс с этими
 * методами, не трогая бизнес-логику.
 *
 * Устройство любого такого провайдера одинаковое:
 *
 *   1. Мы создаём у него платёж и получаем адрес платёжной страницы.
 *   2. Пользователь уходит туда и платит — уже не у нас.
 *   3. Провайдер сам стучится к нам вебхуком: «у платежа X что-то поменялось».
 *   4. Мы НЕ верим телу вебхука и переспрашиваем провайдера: «какой сейчас
 *      статус у X?» — и только этот ответ меняет данные.
 *
 * Пункт 4 — главная защита. Адрес вебхука публичный, прислать на него
 * «платёж X оплачен» может кто угодно. А вот подделать ответ на наш
 * собственный запрос к провайдеру, подписанный нашими ключами, нельзя.
 */

export interface CreatePaymentParams {
  /**
   * Ключ идемпотентности. Если запрос на создание дойдёт до провайдера, а
   * ответ потеряется в сети, повтор с тем же ключом вернёт ТОТ ЖЕ платёж,
   * а не создаст второй. Без него сетевой сбой мог бы списать деньги дважды.
   */
  idempotencyKey: string
  amountKopecks: number
  method: PaymentMethod
  /** Назначение платежа — его увидит пользователь на платёжной странице и в выписке. */
  description: string
  /** Куда провайдер вернёт пользователя после оплаты. */
  returnUrl: string
  /** Наши идентификаторы — провайдер хранит их и показывает в личном кабинете. */
  metadata: Record<string, string>
}

export interface CreatedPayment {
  providerPaymentId: string
  /** Платёжная страница провайдера, куда отправляем пользователя. */
  confirmationUrl: string
}

/** Состояние платежа так, как его видит провайдер, — уже в наших терминах. */
export interface RemotePayment {
  status: PaymentStatus
  /** Сколько на самом деле списано (или будет списано) — в копейках. */
  amountKopecks: number
}

export interface CreateRefundParams {
  providerPaymentId: string
  amountKopecks: number
  /** Повтор возврата с тем же ключом не вернёт деньги второй раз. */
  idempotencyKey: string
}

export interface PaymentProvider {
  readonly name: string
  readonly supportedMethods: readonly PaymentMethod[]

  createPayment(params: CreatePaymentParams): Promise<CreatedPayment>
  getPayment(providerPaymentId: string): Promise<RemotePayment>
  createRefund(params: CreateRefundParams): Promise<void>

  /**
   * Достать из тела вебхука идентификатор платежа. Только идентификатор:
   * статус из тела не берётся никогда (см. пункт 4 выше).
   * `null` — тело не похоже на уведомление этого провайдера.
   */
  parseNotification(body: unknown): string | null
}
