import { randomUUID } from 'node:crypto'
import type { Prisma } from '@prisma/client'
import type { PaymentDto, PaymentMethod, PaymentQuote, StartPaymentInput } from '@tennis/shared'
import { PAYMENT_COMMISSION_BPS, PAYMENT_METHODS, calculatePrice, kopecks } from '@tennis/shared'
import { env } from '../../config/env.js'
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UpstreamError,
} from '../../errors/AppError.js'
import { logger } from '../../lib/logger.js'
import type { MockCheckoutOutcome } from '../../lib/payments/index.js'
import { MockPaymentProvider, paymentProvider } from '../../lib/payments/index.js'
import type { Actor } from '../../types/actor.js'
import { bookingBasePrice } from '../bookings/bookingPrice.js'
import { isPaymentOverdue } from '../bookings/paymentDeadline.js'
import { promoteFromWaitlist } from '../bookings/waitlist.js'
import { aboutBooking, notify } from '../notifications/index.js'
import * as repo from './payments.repository.js'
import type { BookingWithEventRow, PaymentRow } from './dto/payment.dto.js'
import { toPaymentDto } from './dto/payment.dto.js'
import { planWebhook } from './webhookPlan.js'

/**
 * Логика домена платежей.
 *
 * Путь денег:
 *
 *   1. quote   — игрок открывает оплату и видит сумму по каждому способу.
 *   2. start   — выбирает способ; сервер считает сумму, создаёт платёж у
 *                провайдера и отдаёт адрес платёжной страницы.
 *   3. игрок платит на странице провайдера — уже не у нас;
 *   4. webhook — провайдер сообщает, что у платежа что-то поменялось. Сервер
 *                переспрашивает у провайдера статус и только тогда меняет
 *                платёж и бронь.
 *
 * Главное правило: статус платежа и брони меняет ТОЛЬКО шаг 4. Ни ответ
 * на шаге 2, ни возвращение пользователя со страницы оплаты ничего не
 * подтверждают — пользователь мог закрыть вкладку, а мог и подделать
 * адрес возврата.
 */

// ─────────────────────────── кто и что может оплатить ───────────────────────────

/** Платёж видят те же, кто видит бронь: владелец, организатор события и администратор. */
const canSee = (booking: BookingWithEventRow, actor: Actor): boolean =>
  actor.role === 'admin' || booking.userId === actor.id || booking.event.organizerId === actor.id

/**
 * Бронь, которую этот пользователь может оплатить.
 *
 * Платит только владелец брони. Организатор и администратор бронь видят,
 * но платить за игрока не должны — им 403 с объяснением. Остальным — 404,
 * как и везде: чужая бронь неотличима от несуществующей.
 */
const requireOwnBooking = async (bookingId: string, actor: Actor): Promise<BookingWithEventRow> => {
  const booking = await repo.findBookingWithEvent(bookingId)
  if (!booking || !canSee(booking, actor)) throw new NotFoundError('Бронь не найдена')

  if (booking.userId !== actor.id) {
    throw new ForbiddenError('Оплатить бронь может только её владелец')
  }

  return booking
}

/**
 * Можно ли платить за эту бронь прямо сейчас. Вызывается дважды: до
 * транзакции — чтобы быстро ответить понятной ошибкой, и внутри неё под
 * блокировкой — потому что между этими моментами бронь могли отменить.
 */
const assertPayable = (booking: BookingWithEventRow): void => {
  // При оплате на месте онлайн-оплаты нет вовсе: место закреплено при записи.
  if (env.PAYMENT_MODE === 'onsite') {
    throw new ConflictError('Оплата на месте — администратору, оплатить на сайте нельзя')
  }

  switch (booking.status) {
    case 'waitlisted':
      throw new ConflictError('Вы в листе ожидания — оплата откроется, когда освободится место')
    case 'paid':
      throw new ConflictError('Бронь уже оплачена')
    case 'cancelled':
    case 'refunded':
      throw new ConflictError('Бронь отменена')
    case 'pending':
      break
  }

  const { event } = booking
  if (event.status === 'cancelled') throw new ConflictError('Событие отменено')
  if (event.startsAt.getTime() <= Date.now()) throw new ConflictError('Событие уже началось')

  // Бронь бесплатного события сразу получает `paid`, сюда она не дойдёт.
  // Но цену могли обнулить уже после записи — тогда платить всё равно нечего.
  if (priceOf(booking) === 0) throw new ConflictError('Участие бесплатное, оплата не нужна')

  // Фоновая задача отменяет просроченные брони раз в минуту. В эту минуту
  // бронь ещё pending, но начинать по ней новую оплату уже нельзя.
  if (isPaymentOverdue(booking, new Date())) {
    throw new ConflictError('Срок оплаты истёк — место передано следующему в очереди')
  }
}

/**
 * Цена участия для этой брони: зафиксированная при записи или текущая —
 * что меньше (см. bookings/bookingPrice.ts). Не текущая цена события: игрок
 * не платит больше, чем видел при записи.
 */
const priceOf = (booking: BookingWithEventRow) =>
  kopecks(bookingBasePrice(booking.priceKopecks, booking.event.priceKopecks))

const isAvailable = (method: PaymentMethod): boolean =>
  paymentProvider.supportedMethods.includes(method)

// ─────────────────────────────── 1. расчёт суммы ───────────────────────────────

export const getQuote = async (bookingId: string, actor: Actor): Promise<PaymentQuote> => {
  const booking = await requireOwnBooking(bookingId, actor)
  assertPayable(booking)

  const base = priceOf(booking)

  return {
    bookingId: booking.id,
    options: PAYMENT_METHODS.map((method) => ({
      method,
      commissionBps: PAYMENT_COMMISSION_BPS[method],
      available: isAvailable(method),
      breakdown: calculatePrice(base, method),
    })),
  }
}

// ─────────────────────────────── 2. старт оплаты ───────────────────────────────

/**
 * Сколько ждать, прежде чем считать «застрявшей» попытку, которая создана у
 * нас, но ещё не получила ответа от провайдера. Запрос к провайдеру
 * ограничен 10 секундами, так что минута — с большим запасом.
 */
const CREATION_GRACE_MS = 60_000

/**
 * Начать оплату.
 *
 * Сначала платёж записывается у нас (в транзакции, под блокировкой
 * события), и только потом идёт запрос к провайдеру — уже вне транзакции.
 * Держать блокировку и соединение с базой, пока внешний сервис думает до
 * десяти секунд, нельзя: на это время встанут все записи на событие.
 *
 * Двойной клик и повторное открытие страницы оплаты не создают второй
 * платёж: если тем же способом уже есть незавершённая попытка, отдаётся
 * она. Если игрок сменил способ — создаётся новая попытка, а старая
 * просто истечёт у провайдера. Если он умудрится оплатить обе, лишний
 * платёж вернётся сам (см. webhookPlan.ts, случай 2).
 */
export const start = async (input: StartPaymentInput, actor: Actor): Promise<PaymentDto> => {
  if (!isAvailable(input.method)) {
    throw new ConflictError('Этот способ оплаты сейчас недоступен')
  }

  const precheck = await requireOwnBooking(input.bookingId, actor)
  assertPayable(precheck)

  const result = await repo.transaction(async (tx) => {
    await repo.lockEvent(tx, precheck.eventId)

    const booking = await repo.findBookingInTx(tx, precheck.id)
    if (!booking) throw new NotFoundError('Бронь не найдена')
    assertPayable(booking)

    const inFlight = await repo.findInFlightPayment(tx, booking.id)
    const base = priceOf(booking)

    /**
     * Переиспользуем незавершённую попытку, только если сумма в ней всё ещё
     * верная: организатор мог снизить цену, пока игрок думал, — тогда нужна
     * новая попытка на меньшую сумму, а старая просто истечёт у провайдера.
     */
    if (
      inFlight?.method === input.method &&
      inFlight.confirmationUrl &&
      inFlight.baseKopecks === base
    ) {
      return { payment: inFlight, reused: true }
    }

    if (
      inFlight &&
      !inFlight.providerPaymentId &&
      Date.now() - inFlight.createdAt.getTime() < CREATION_GRACE_MS
    ) {
      throw new ConflictError('Оплата уже создаётся, подождите несколько секунд')
    }

    /**
     * Сумма считается здесь, на сервере, по цене этой брони (priceOf) в
     * момент оплаты и записывается в платёж целиком. Дальше она не
     * пересчитывается.
     */
    const price = calculatePrice(base, input.method)

    const payment = await repo.createPayment(tx, {
      bookingId: booking.id,
      method: input.method,
      status: 'pending',
      baseKopecks: price.base,
      commissionKopecks: price.commission,
      totalKopecks: price.total,
      idempotencyKey: randomUUID(),
    })

    return { payment, reused: false }
  })

  if (result.reused) return toPaymentDto(result.payment)

  return toPaymentDto(await createAtProvider(result.payment, precheck, input.returnPath))
}

const createAtProvider = async (
  payment: PaymentRow,
  booking: BookingWithEventRow,
  returnPath: string | undefined,
): Promise<PaymentRow> => {
  try {
    const created = await paymentProvider.createPayment({
      idempotencyKey: payment.idempotencyKey,
      amountKopecks: payment.totalKopecks,
      method: payment.method,
      description: `Участие: ${booking.event.title}`,
      returnUrl: `${env.APP_PUBLIC_URL}${returnPath ?? `/bookings/${booking.id}`}`,
      metadata: { bookingId: booking.id, paymentId: payment.id },
    })

    return await repo.updatePayment(payment.id, {
      providerPaymentId: created.providerPaymentId,
      confirmationUrl: created.confirmationUrl,
    })
  } catch (error) {
    /**
     * Провайдер не создал платёж — значит, денег по нему не будет, и эту
     * попытку можно честно закрыть как неудачную. Это единственное место,
     * где статус платежа меняется не вебхуком: до провайдера платёж так и
     * не дошёл, сообщать о нём провайдеру нечего.
     */
    await repo.updatePayment(payment.id, { status: 'failed' })

    if (error instanceof UpstreamError) throw error
    logger.error({ err: error, paymentId: payment.id }, 'Не удалось создать платёж у провайдера')
    throw new UpstreamError('Платёжный сервис недоступен, попробуйте позже')
  }
}

// ───────────────────────────────── просмотр ─────────────────────────────────

/**
 * Платёж по идентификатору. Клиент опрашивает этот адрес, вернувшись со
 * страницы оплаты, чтобы обновить экран. Это только чтение из нашей базы —
 * к провайдеру отсюда никто не ходит и ничего не подтверждает.
 */
export const getById = async (id: string, actor: Actor): Promise<PaymentDto> => {
  const payment = await repo.findPaymentById(id)
  if (!payment || !canSee(payment.booking, actor)) throw new NotFoundError('Платёж не найден')

  return toPaymentDto(payment)
}

// ───────────────────────────────── 4. вебхук ─────────────────────────────────

/**
 * Уведомление от провайдера.
 *
 * Отвечать надо быстро и предсказуемо: провайдер повторяет уведомление,
 * пока не получит 200. Поэтому:
 *  - непонятное тело и неизвестный платёж — 200 и запись в лог: повтор
 *    ничего не изменит, а очередь повторов у провайдера засорится;
 *  - провайдер не ответил на наш встречный запрос — ошибка (502), пусть
 *    повторит позже, это ровно тот случай, когда повтор поможет.
 */
export const handleWebhook = async (body: unknown): Promise<void> => {
  const providerPaymentId = paymentProvider.parseNotification(body)

  if (!providerPaymentId) {
    logger.warn({ body }, 'Вебхук: тело не похоже на уведомление провайдера')
    return
  }

  await syncWithProvider(providerPaymentId, body)
}

const syncWithProvider = async (providerPaymentId: string, payload: unknown): Promise<void> => {
  const known = await repo.findPaymentByProviderId(providerPaymentId)

  if (!known) {
    logger.warn({ providerPaymentId }, 'Вебхук: платёж с таким идентификатором у нас не создавался')
    return
  }

  /** Тело вебхука не доказательство. Доказательство — ответ самого провайдера. */
  const remote = await paymentProvider.getPayment(providerPaymentId)

  const outcome = await repo.transaction(async (tx) => {
    await repo.lockEvent(tx, known.booking.eventId)

    // Перечитываем под блокировкой: параллельно мог прийти повтор того же вебхука.
    const payment = await repo.findPaymentInTx(tx, known.id)
    if (!payment) return null

    const others = await repo.countOtherSucceededPayments(tx, payment.bookingId, payment.id)

    const plan = planWebhook({
      payment: { status: payment.status, totalKopecks: payment.totalKopecks },
      booking: { status: payment.booking.status },
      remote,
      hasOtherSucceededPayment: others > 0,
    })

    await repo.updatePaymentInTx(tx, payment.id, {
      ...(plan.paymentStatus ? { status: plan.paymentStatus } : {}),
      lastWebhookPayload: payload as Prisma.InputJsonValue,
    })

    if (plan.bookingStatus) {
      await repo.updateBookingStatus(tx, payment.bookingId, plan.bookingStatus)
    }

    if (plan.releasesSeat) {
      await promoteFromWaitlist(tx, payment.booking.event)
    }

    /**
     * Уведомления — в этой же транзакции, по тому, что реально изменилось:
     * повтор того же вебхука изменений не даёт, и второго уведомления не будет.
     */
    const data = (amountKopecks: number) =>
      aboutBooking(payment.booking, payment.booking.event, { amountKopecks })

    if (plan.bookingStatus === 'paid') {
      await notify(tx, {
        userId: payment.booking.userId,
        type: 'payment_succeeded',
        data: data(payment.totalKopecks),
      })
    }

    if (plan.paymentStatus === 'refunded') {
      await notify(tx, {
        userId: payment.booking.userId,
        type: 'refund_succeeded',
        data: data(remote.amountKopecks),
      })
    }

    return { payment, plan }
  })

  if (!outcome) return
  const { payment, plan } = outcome

  const context = { paymentId: payment.id, bookingId: payment.bookingId, remote }

  if (plan.warning === 'amount_mismatch') {
    logger.error(
      { ...context, expected: payment.totalKopecks },
      'Провайдер списал не ту сумму — место не подтверждено, деньги возвращаются',
    )
  } else if (plan.warning === 'booking_not_payable') {
    logger.warn(
      { ...context, bookingStatus: payment.booking.status },
      'Оплата пришла за бронь, которую уже нельзя оплатить, — деньги возвращаются',
    )
  } else if (plan.warning === 'impossible_transition') {
    logger.error(
      { ...context, current: payment.status },
      'Провайдер сообщил невозможный переход статуса — ничего не меняем, нужен разбор',
    )
  } else if (plan.paymentStatus) {
    logger.info({ ...context, status: plan.paymentStatus }, 'Статус платежа обновлён')
  }

  if (plan.refundKopecks !== null) {
    await requestRefundSafely(payment, plan.refundKopecks)
  }
}

// ───────────────────────────────── возвраты ─────────────────────────────────

/**
 * Попросить провайдера вернуть деньги. Статус платежа здесь не меняется:
 * `refunded` поставит вебхук, когда возврат действительно пройдёт.
 *
 * Ключ идемпотентности привязан к платежу: сколько бы раз ни вызвали
 * возврат одного платежа, деньги вернутся один раз.
 */
const requestRefund = async (payment: PaymentRow, amountKopecks: number): Promise<void> => {
  if (!payment.providerPaymentId) {
    throw new ConflictError('Платёж не дошёл до провайдера — возвращать нечего')
  }

  await paymentProvider.createRefund({
    providerPaymentId: payment.providerPaymentId,
    amountKopecks,
    idempotencyKey: `refund-${payment.id}`,
  })

  logger.info({ paymentId: payment.id, amountKopecks }, 'Запрошен возврат')
}

/**
 * Возврат, который не должен ронять вызывающий код.
 *
 * Отмена брони уже состоялась, и откатывать её из-за того, что провайдер
 * не ответил, нельзя — игрок отменил бронь и должен увидеть её отменённой.
 * Неудачный возврат пишется в лог как ошибка; повторить его может
 * администратор через `POST /api/payments/:id/refund`.
 */
const requestRefundSafely = async (payment: PaymentRow, amountKopecks: number): Promise<void> => {
  try {
    await requestRefund(payment, amountKopecks)
  } catch (error) {
    logger.error(
      { err: error, paymentId: payment.id, bookingId: payment.bookingId, amountKopecks },
      'Возврат не удался — нужен повтор вручную',
    )
  }
}

/**
 * Вернуть деньги за бронь. Зовётся доменом броней при отмене оплаченной
 * брони и при отмене всего события. Возвращается последний успешный
 * платёж — целиком, вместе с комиссией.
 */
export const refundBooking = async (bookingId: string): Promise<void> => {
  const payment = await repo.findLatestSucceededPayment(bookingId)

  if (!payment) {
    // Бесплатное событие или бронь, оплаченная мимо системы (демо-данные).
    logger.info({ bookingId }, 'У брони нет успешного платежа — возвращать нечего')
    return
  }

  await requestRefundSafely(payment, payment.totalKopecks)
}

/** Повторить возврат вручную. Только для администратора — роль проверяет маршрут. */
export const refundPayment = async (id: string): Promise<PaymentDto> => {
  const payment = await repo.findPaymentById(id)
  if (!payment) throw new NotFoundError('Платёж не найден')

  if (payment.status !== 'succeeded') {
    throw new ConflictError('Вернуть можно только успешный платёж')
  }

  await requestRefund(payment, payment.totalKopecks)

  return toPaymentDto(payment)
}

// ──────────────────────── заглушка платёжной страницы ────────────────────────

/**
 * «Платёжная страница» заглушки. Существует, только пока включён
 * PAYMENT_PROVIDER=mock; с настоящим провайдером этих адресов нет —
 * маршруты даже не регистрируются (см. payments.routes.ts).
 */
const requireMockProvider = (): MockPaymentProvider => {
  if (!(paymentProvider instanceof MockPaymentProvider)) throw new NotFoundError()
  return paymentProvider
}

export const getMockCheckout = (providerPaymentId: string) =>
  requireMockProvider().getCheckout(providerPaymentId)

/** Возвращает адрес, куда отправить пользователя после нажатия кнопки. */
export const completeMockCheckout = (
  providerPaymentId: string,
  outcome: MockCheckoutOutcome,
): string => requireMockProvider().completeCheckout(providerPaymentId, outcome)
