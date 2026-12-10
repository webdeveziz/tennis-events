import { COURT, FLOODLIGHTS, STADIUM } from './courtConfig'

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
