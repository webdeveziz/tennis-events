import { CAMERA } from './courtConfig'
import { standSurfaceHeight } from './layout'
import type { AutoOffset, OrbitView } from './orbitControl'
import { IDLE_VIEW } from './orbitControl'

/**
 * Где камера в момент времени `time` — чистые функции, без Three.js.
 *
 * Камера облетает корт дугой и слегка «дышит» по высоте. Пользователь может
 * повернуть её вокруг корта и поднять (см. orbitControl.ts) — тогда облёт
 * идёт уже вокруг того места, где её оставили. Вынесено из CourtScene,
 * чтобы всё это можно было проверить тестом: камера ни в какой момент и ни
 * при каком повороте не должна оказаться внутри трибуны или смотреть на
 * корт сквозь неё (см. __tests__/cameraPath.test.ts).
 *
 * @param still  уменьшение движения: собственного облёта нет.
 */

/** Вклад собственного облёта камеры в момент `time`. */
export const autoOffsetAt = (time: number, still: boolean): AutoOffset => {
  if (still) return { yaw: 0, lift: 0 }
  return {
    yaw: CAMERA.orbitAngle * Math.sin((time / CAMERA.orbitPeriod) * Math.PI * 2),
    lift: CAMERA.heightBreath * Math.sin((time / CAMERA.heightPeriod) * Math.PI * 2),
  }
}

/** Облёт по числам конфига и повороту пользователя, как есть — без страховки. */
export const orbitAt = (
  time: number,
  still: boolean,
  view: OrbitView = IDLE_VIEW,
): { x: number; y: number; z: number } => {
  const auto = autoOffsetAt(time, still)
  const angle = view.yaw + auto.yaw * view.autoWeight

  return {
    x: Math.sin(angle) * CAMERA.radius,
    y: CAMERA.height + view.lift + auto.lift,
    z: Math.cos(angle) * CAMERA.radius,
  }
}

/** Положение камеры: облёт плюс страховка от прохода сквозь трибуну. */
export const cameraPositionAt = (
  time: number,
  still: boolean,
  view: OrbitView = IDLE_VIEW,
): { x: number; y: number; z: number } => {
  const { x, y: orbitY, z } = orbitAt(time, still, view)

  /**
   * Страховка: камера не опускается ниже того, что под ней, плюс зазор.
   * При нынешних числах конфига она не срабатывает (это проверяет тест), но
   * если кто-то поменяет радиус или высоту облёта, камера поднимется над
   * трибуной, а не пройдёт сквозь неё.
   */
  const y = Math.max(orbitY, standSurfaceHeight(x, z) + CAMERA.clearance)

  return { x, y, z }
}
