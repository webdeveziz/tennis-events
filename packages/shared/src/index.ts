/**
 * @tennis/shared — единственный источник правды для того, что знают обе стороны.
 *
 * Если тип нужен и фронтенду, и бэкенду — он объявляется здесь.
 * Дублирование доменных типов в apps/* — повод остановиться и перенести их сюда.
 */

export * from './domain/enums.js'
export * from './domain/money.js'

export * from './schemas/auth.js'
export * from './schemas/event.js'
export * from './schemas/booking.js'
export * from './schemas/payment.js'

export * from './types/api.js'
