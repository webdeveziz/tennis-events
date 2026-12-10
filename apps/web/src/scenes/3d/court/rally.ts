import { BALL, RALLY } from './courtConfig'

/**
 * Траектория мяча в розыгрыше — чистая математика, без Three.js.
 *
 * Положение мяча — функция времени, а не результат накопления скоростей
 * кадр за кадром. Поэтому оно не зависит от частоты кадров (на 144 Гц мяч
 * летит так же, как на 30), а любой момент можно посчитать напрямую —
 * так получается статичный кадр для reduced-motion и проверяются тесты.
 */

export interface BallState {
  x: number
  y: number
  z: number
  /** Куда летит мяч по длине корта: +1 или −1. Нужно для направления вращения. */
  direction: 1 | -1
}

/** Чередование поперечных позиций: кросс, по линии, в центр — чтобы розыгрыш не выглядел маятником. */
const LATERAL_PATTERN = [-1, 0.8, -0.2, 1, -0.7, 0.3] as const

const lateralAt = (shot: number): number =>
  RALLY.lateralSpread * LATERAL_PATTERN[shot % LATERAL_PATTERN.length]!

const lerp = (from: number, to: number, t: number): number => from + (to - from) * t

/** Дуга: прямая между точками плюс горб высотой `arc` в середине. */
const arcY = (from: number, to: number, arc: number, t: number): number =>
  lerp(from, to, t) + 4 * arc * t * (1 - t)

export const ballStateAt = (time: number): BallState => {
  const safeTime = Math.max(0, time)
  const shot = Math.floor(safeTime / RALLY.shotDuration)
  const s = (safeTime % RALLY.shotDuration) / RALLY.shotDuration

  const direction: 1 | -1 = shot % 2 === 0 ? 1 : -1
  const z = lerp(lateralAt(shot), lateralAt(shot + 1), s)

  // Мяч касается корта своим низом, поэтому «на земле» — это высота радиуса.
  const ground = BALL.radius

  if (s < RALLY.bounceAt) {
    const t = s / RALLY.bounceAt
    return {
      x: lerp(-direction * RALLY.hitterX, direction * RALLY.bounceX, t),
      y: arcY(RALLY.hitHeight, ground, RALLY.arc, t),
      z,
      direction,
    }
  }

  const t = (s - RALLY.bounceAt) / (1 - RALLY.bounceAt)
  return {
    x: lerp(direction * RALLY.bounceX, direction * RALLY.hitterX, t),
    y: arcY(ground, RALLY.hitHeight, RALLY.arcAfterBounce, t),
    z,
    direction,
  }
}

export interface BounceState {
  x: number
  z: number
  /** Сколько секунд прошло с отскока. */
  age: number
}

/**
 * Последний отскок к моменту `time` — где он был и как давно. По нему
 * рисуется расходящийся круг на покрытии. До первого отскока — null.
 */
export const lastBounceAt = (time: number): BounceState | null => {
  const safeTime = Math.max(0, time)
  const bounceOffset = RALLY.shotDuration * RALLY.bounceAt

  // Номер удара, чей отскок последним случился не позже `time`.
  const shot = Math.floor((safeTime - bounceOffset) / RALLY.shotDuration)
  if (shot < 0) return null

  const direction = shot % 2 === 0 ? 1 : -1
  const bounceTime = shot * RALLY.shotDuration + bounceOffset

  return {
    x: direction * RALLY.bounceX,
    z: lerp(lateralAt(shot), lateralAt(shot + 1), RALLY.bounceAt),
    age: safeTime - bounceTime,
  }
}
