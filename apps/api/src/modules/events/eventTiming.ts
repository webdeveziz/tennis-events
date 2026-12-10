/**
 * Время события — чистые функции: текущий момент передаётся аргументом,
 * поэтому правила проверяются тестами без базы и часов.
 */

const MINUTE = 60_000

/** Когда игра заканчивается: начало плюс длительность. */
export const eventEndsAt = (event: { startsAt: Date; durationMinutes: number }): Date =>
  new Date(event.startsAt.getTime() + event.durationMinutes * MINUTE)

/**
 * Игра закончилась. Именно закончилась, а не началась: событие, которое
 * идёт прямо сейчас, ещё не «прошедшее» — на него смотрят, его обсуждают.
 */
export const isEventFinished = (
  event: { startsAt: Date; durationMinutes: number },
  now: Date,
): boolean => eventEndsAt(event).getTime() <= now.getTime()
