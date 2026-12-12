import { describe, expect, it } from 'vitest'
import { CAMERA, CONTROLS } from '../courtConfig'
import { cameraPositionAt, orbitAt } from '../cameraPath'
import { standSurfaceHeight, towerPositions } from '../layout'

/**
 * Облёт камеры проверяется по геометрии, а не скриншотами: полный круг
 * длится десятки секунд, и в нём легко пропустить плохой участок.
 * Перебираем время с мелким шагом на отрезке, где сходятся оба периода
 * (облёт и «дыхание»).
 */
const DURATION = CAMERA.orbitPeriod * CAMERA.heightPeriod
const STEP = 0.25

const times = Array.from({ length: Math.ceil(DURATION / STEP) }, (_, i) => i * STEP)

/** Куда смотрит камера: центр корта на высоте взгляда (без поправки на мяч). */
const target = { x: 0, y: CAMERA.targetY, z: 0 }

/** Минимальный зазор над головами зрителей, м. */
const CLEARANCE = 0.5

/** Минимальное расстояние по горизонтали от камеры до столба вышки, м. */
const TOWER_CLEARANCE = 3

describe('cameraPositionAt', () => {
  /**
   * Проверяется облёт по числам конфига, без страховки из cameraPositionAt:
   * страховка лишь поднимает камеру, и с ней этот тест проходил бы всегда.
   * Здесь важно, что сами числа облёта безопасны.
   */
  it('облёт по конфигу не заводит камеру внутрь трибуны или в толпу', () => {
    const bad = times.filter((t) => {
      const p = orbitAt(t, false)
      return p.y < standSurfaceHeight(p.x, p.z) + CLEARANCE
    })
    expect(bad, `камера в трибуне в моменты: ${bad.slice(0, 5).join(', ')} с`).toEqual([])
  })

  it('между камерой и кортом нет трибуны', () => {
    const blocked = times.filter((t) => {
      const p = cameraPositionAt(t, false)
      // Идём по лучу от камеры к корту и смотрим, не ниже ли он поверхности трибуны.
      for (let k = 0.02; k < 1; k += 0.02) {
        const x = p.x + (target.x - p.x) * k
        const y = p.y + (target.y - p.y) * k
        const z = p.z + (target.z - p.z) * k
        if (y < standSurfaceHeight(x, z)) return true
      }
      return false
    })
    expect(blocked, `обзор закрыт в моменты: ${blocked.slice(0, 5).join(', ')} с`).toEqual([])
  })

  it('при уменьшении движения камера неподвижна и тоже видит корт', () => {
    const a = cameraPositionAt(0, true)
    const b = cameraPositionAt(123.4, true)
    expect(a).toEqual(b)
    expect(a.y).toBeGreaterThan(standSurfaceHeight(a.x, a.z) + CLEARANCE)
  })
})

/**
 * Пользователь может повернуть камеру на любой угол и поднять её в пределах
 * CONTROLS, а облёт добавит сверху свою дугу и «дыхание». Перебираем все
 * углы с шагом в градус и крайние высоты — самый низкий и самый высокий
 * случай.
 */
describe('камера, повёрнутая пользователем', () => {
  const yaws = Array.from({ length: 360 }, (_, i) => (i * Math.PI) / 180)
  const lowest = CONTROLS.minLift - CAMERA.heightBreath
  const highest = CONTROLS.maxLift + CAMERA.heightBreath
  const positions = yaws.flatMap((yaw) =>
    [lowest, highest].map((lift) => orbitAt(0, true, { yaw, lift, autoWeight: 0 })),
  )

  it('на любом угле и высоте не заходит внутрь трибуны', () => {
    const bad = positions.filter((p) => p.y < standSurfaceHeight(p.x, p.z) + CLEARANCE)
    expect(bad.slice(0, 3)).toEqual([])
  })

  it('на любом угле и высоте видит корт поверх трибун', () => {
    const blocked = positions.filter((p) => {
      for (let k = 0.02; k < 1; k += 0.02) {
        const x = p.x + (target.x - p.x) * k
        const y = p.y + (target.y - p.y) * k
        const z = p.z + (target.z - p.z) * k
        if (y < standSurfaceHeight(x, z)) return true
      }
      return false
    })
    expect(blocked.slice(0, 3)).toEqual([])
  })

  it('не задевает вышки прожекторов', () => {
    const tooClose = positions.filter((p) =>
      towerPositions.some(([tx, tz]) => Math.hypot(p.x - tx, p.z - tz) < TOWER_CLEARANCE),
    )
    expect(tooClose.slice(0, 3)).toEqual([])
  })
})

describe('standSurfaceHeight', () => {
  it('над кортом и зоной за линиями пусто', () => {
    expect(standSurfaceHeight(0, 0)).toBe(0)
    expect(standSurfaceHeight(15, 8)).toBe(0)
  })

  it('трибуны поднимаются рядами от корта наружу', () => {
    const first = standSurfaceHeight(0, 11)
    const last = standSurfaceHeight(0, 23.5)
    expect(first).toBeGreaterThan(0)
    expect(last).toBeGreaterThan(first)
  })

  it('открытые углы стадиона пусты — там вышки, а не трибуны', () => {
    expect(standSurfaceHeight(28, 20)).toBe(0)
  })
})
