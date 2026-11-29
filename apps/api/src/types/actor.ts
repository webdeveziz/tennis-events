import type { UserRole } from '@tennis/shared'

/**
 * Кто совершает действие.
 *
 * Сервисы принимают это вместо `req.user`: по правилам проекта сервис не
 * знает, что его позвали по HTTP, и должен одинаково работать из
 * обработчика запроса, из консольного скрипта и из обработчика очереди.
 *
 * Тип лежит отдельно, а не в одном из модулей, потому что нужен всем:
 * если его объявить в events, то bookings придётся импортировать events —
 * и наоборот, а это кольцевая зависимость.
 */
export interface Actor {
  id: string
  role: UserRole
}

/** Администратору можно всё; остальным — только своё. */
export const isOwnerOrAdmin = (ownerId: string, actor: Actor): boolean =>
  actor.role === 'admin' || ownerId === actor.id
