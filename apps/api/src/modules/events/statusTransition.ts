import type { EventStatus } from '@tennis/shared'

/**
 * Какие смены статуса события разрешены через правку (PATCH).
 *
 * Чистая функция: на вход — текущий статус, желаемый и число действующих
 * броней; на выход — можно ли, а если нельзя, то почему. Базы и HTTP здесь
 * нет, поэтому все правила проверяются тестами напрямую.
 *
 *   draft ──опубликовать──▶ published
 *   published ──снять с публикации──▶ draft   только если никто не записан
 *
 * Отмена события — не правка, а отдельное действие (`POST /:id/cancel`): она
 * гасит брони и возвращает деньги. Поэтому `cancelled` и `completed` сюда не
 * попадают ни как цель (схема запроса их не пропустит), ни как источник:
 * отменённое и прошедшее событие обратно не возвращаются.
 */

export type TransitionVerdict =
  { allowed: true } | { allowed: false; reason: 'has_bookings' | 'cancelled' | 'completed' }

export const checkStatusTransition = (
  from: EventStatus,
  to: EventStatus,
  activeBookings: number,
): TransitionVerdict => {
  if (from === to) return { allowed: true }

  /**
   * Отменённое событие «воскрешать» нельзя: все его брони уже отменены и
   * деньги возвращены. Опубликовать его снова — значит показать в каталоге
   * событие, на которое у бывших участников нет мест. Нужна игра — создаётся
   * новое событие.
   */
  if (from === 'cancelled') return { allowed: false, reason: 'cancelled' }
  if (from === 'completed') return { allowed: false, reason: 'completed' }

  /**
   * Снять с публикации событие, на которое уже записались, нельзя: оно
   * пропало бы у игроков («не найдено»), а их брони и деньги повисли бы.
   * Честный путь — отменить событие: брони отменятся, деньги вернутся.
   */
  if (from === 'published' && to === 'draft' && activeBookings > 0) {
    return { allowed: false, reason: 'has_bookings' }
  }

  return { allowed: true }
}
