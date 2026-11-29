/**
 * Деньги.
 *
 * Главное правило проекта: суммы хранятся и считаются ТОЛЬКО в копейках,
 * целыми числами. Рубли с дробной частью существуют лишь в момент показа
 * пользователю.
 *
 * Причина простая: 0.1 + 0.2 !== 0.3. В деньгах такая погрешность со временем
 * превращается в расхождение с платёжным провайдером, которое невозможно объяснить.
 */

import type { PaymentMethod } from './enums.js'

/** Сумма в копейках. Брендированный тип, чтобы не перепутать с рублями. */
export type Kopecks = number & { readonly __brand: 'Kopecks' }

export const kopecks = (value: number): Kopecks => {
  if (!Number.isInteger(value)) {
    throw new Error(`Сумма в копейках должна быть целым числом, получено: ${value}`)
  }
  if (value < 0) {
    throw new Error(`Сумма не может быть отрицательной, получено: ${value}`)
  }
  return value as Kopecks
}

export const fromRubles = (rubles: number): Kopecks => kopecks(Math.round(rubles * 100))

export const toRubles = (value: Kopecks): number => value / 100

/**
 * Комиссия платёжного метода в базисных пунктах (1/100 процента).
 * 300 б.п. = 3%. Целые числа, чтобы комиссия тоже считалась без плавающей точки.
 */
export const PAYMENT_COMMISSION_BPS: Record<PaymentMethod, number> = {
  card: 300,
  sbp: 0,
  yoomoney: 200,
}

export const BPS_DENOMINATOR = 10_000

/**
 * Комиссия с суммы. Округление — вверх, в пользу платёжного провайдера:
 * недобрать комиссию хуже, чем взять лишнюю копейку.
 */
export const commissionFor = (amount: Kopecks, method: PaymentMethod): Kopecks => {
  const bps = PAYMENT_COMMISSION_BPS[method]
  return kopecks(Math.ceil((amount * bps) / BPS_DENOMINATOR))
}

export interface PriceBreakdown {
  /** Цена участия, назначенная организатором. */
  base: Kopecks
  /** Комиссия выбранного способа оплаты. */
  commission: Kopecks
  /** Итого к списанию. */
  total: Kopecks
  method: PaymentMethod
}

/**
 * Полный расчёт суммы к оплате.
 *
 * Вызывается ТОЛЬКО на сервере. Клиент показывает то, что вернул сервер,
 * и никогда не присылает сумму сам — иначе её можно поправить в браузере.
 */
export const calculatePrice = (base: Kopecks, method: PaymentMethod): PriceBreakdown => {
  const commission = commissionFor(base, method)
  return {
    base,
    commission,
    total: kopecks(base + commission),
    method,
  }
}
