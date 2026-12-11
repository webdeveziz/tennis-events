import { CAMERA } from './courtConfig'
import { standSurfaceHeight } from './layout'

/**
 * Где камера в момент времени `time` — чистые функции, без Three.js.
 *
 * Камера облетает корт дугой и слегка «дышит» по высоте. Вынесено из
 * CourtScene, чтобы весь облёт можно было проверить тестом: камера ни в
 * какой момент не должна оказаться внутри трибуны или смотреть на корт
 * сквозь неё (см. __tests__/cameraPath.test.ts).
 *
 * `orbitAt` — облёт по числам конфига, как есть.
 *
 * @param still  уменьшение движения: камера стоит в центре дуги.
 */
export const orbitAt = (time: number, still: boolean): { x: number; y: number; z: number } => {
  const angle = still ? 0 : CAMERA.orbitAngle * Math.sin((time / CAMERA.orbitPeriod) * Math.PI * 2)
  const breath = still
    ? 0
    : CAMERA.heightBreath * Math.sin((time / CAMERA.heightPeriod) * Math.PI * 2)

  return {
    x: Math.sin(angle) * CAMERA.radius,
    y: CAMERA.height + breath,
    z: Math.cos(angle) * CAMERA.radius,
  }
}

/** Положение камеры: облёт плюс страховка от прохода сквозь трибуну. */
export const cameraPositionAt = (
  time: number,
  still: boolean,
): { x: number; y: number; z: number } => {
  const { x, y: orbitY, z } = orbitAt(time, still)

  /**
   * Страховка: камера не опускается ниже того, что под ней, плюс зазор.
   * При нынешних числах конфига она не срабатывает (это проверяет тест), но
   * если кто-то поменяет радиус или высоту облёта, камера поднимется над
   * трибуной, а не пройдёт сквозь неё.
   */
  const y = Math.max(orbitY, standSurfaceHeight(x, z) + CAMERA.clearance)

  return { x, y, z }
}
