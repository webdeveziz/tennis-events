import { COURT, CROWD, FLOODLIGHTS, STADIUM } from './courtConfig'

/**
 * Геометрия стадиона, вычисленная из конфига: где борта, где начинаются
 * трибуны, где стоят вышки. Одно место, чтобы объекты не пересчитывали
 * одно и то же каждый по-своему и не разъезжались.
 */

const halfLength = COURT.length / 2
const halfWidth = COURT.doublesWidth / 2

/** Внутренний край бортов — граница зоны за линиями. */
export const boards = {
  halfX: halfLength + COURT.runoff.behind,
  halfZ: halfWidth + COURT.runoff.side,
}

/** Первый ряд трибун. */
export const stands = {
  halfX: boards.halfX + STADIUM.standGap,
  halfZ: boards.halfZ + STADIUM.standGap,
  depth: STADIUM.rows * STADIUM.rowDepth,
  height: STADIUM.rows * STADIUM.rowRise,
}

/** Внешний край трибун. */
export const outer = {
  halfX: stands.halfX + stands.depth,
  halfZ: stands.halfZ + stands.depth,
}

/**
 * Вышки прожекторов — только на дальней от камеры стороне: две за дальней
 * трибуной, по одной за трибунами у задних линий. Камера всегда смотрит с
 * ближней стороны, и вышка у неё за спиной лишь перекрывала бы кадр
 * столбом, а дальние горят над трибуной — ради них и закат.
 */
export const towerPositions: Array<[number, number]> = [
  [-stands.halfX * 0.85, -(outer.halfZ + FLOODLIGHTS.outset)],
  [stands.halfX * 0.85, -(outer.halfZ + FLOODLIGHTS.outset)],
  [-(outer.halfX + FLOODLIGHTS.outset), -stands.halfZ * 0.5],
  [outer.halfX + FLOODLIGHTS.outset, -stands.halfZ * 0.5],
]

/**
 * Высота самой высокой точки стадиона над местом (x, z): ступень трибуны
 * вместе со зрителями на ней или парапет. Вне трибун — 0.
 *
 * Нужна камере: облетая корт, она не должна заходить внутрь трибуны или
 * смотреть на корт сквозь неё (см. cameraPath.ts).
 */
export const standSurfaceHeight = (x: number, z: number): number => {
  const ax = Math.abs(x)
  const az = Math.abs(z)
  const parapetTop = stands.height + STADIUM.parapet
  // Парапет стоит сразу за последним рядом, толщиной 0,4 м.
  const parapetDepth = 0.4

  /** Высота над рядом, в который попадает точка на расстоянии `fromStart` от первого ряда. */
  const rowTop = (fromStart: number): number => {
    const row = Math.min(STADIUM.rows - 1, Math.floor(fromStart / STADIUM.rowDepth))
    return (row + 1) * STADIUM.rowRise + CROWD.maxHeight
  }

  // Боковые трибуны: вдоль длинной стороны корта.
  if (ax <= stands.halfX) {
    if (az >= stands.halfZ && az < outer.halfZ) return rowTop(az - stands.halfZ)
    if (az >= outer.halfZ && az <= outer.halfZ + parapetDepth) return parapetTop
  }

  // Трибуны за задними линиями.
  if (az <= stands.halfZ) {
    if (ax >= stands.halfX && ax < outer.halfX) return rowTop(ax - stands.halfX)
    if (ax >= outer.halfX && ax <= outer.halfX + parapetDepth) return parapetTop
  }

  return 0
}
