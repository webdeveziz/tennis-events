import { describe, expect, it } from 'vitest'
import { CONTROLS } from '../courtConfig'
import { OrbitControl } from '../orbitControl'

const W = 1000
const H = 500
const still = { yaw: 0, lift: 0 }

/** Протащить на dx пикселей несколькими шагами по 16 мс, начиная с момента `from`. */
const swipe = (control: OrbitControl, dx: number, steps: number, from = 0) => {
  for (let i = 1; i <= steps; i += 1) control.drag(dx / steps, 0, W, H, from + i * 0.016)
  return from + steps * 0.016
}

describe('OrbitControl', () => {
  it('пока не трогали — облёт в полную силу и камера на месте', () => {
    const control = new OrbitControl()
    expect(control.view).toEqual({ yaw: 0, lift: 0, autoWeight: 1 })
    expect(control.isMoving).toBe(false)
  })

  it('перетаскивание на всю ширину поворачивает на yawPerWidth', () => {
    const control = new OrbitControl()
    control.beginDrag(still)
    control.drag(-W, 0, W, H, 0.1)
    expect(control.view.yaw).toBeCloseTo(CONTROLS.yawPerWidth)
  })

  it('на время перетаскивания облёт выключен, а его поворот переходит к пользователю — без рывка', () => {
    const control = new OrbitControl()
    control.beginDrag({ yaw: 0.3, lift: 1 })
    expect(control.view).toEqual({ yaw: 0.3, lift: 0, autoWeight: 0 })
  })

  it('подъём ограничен пределами', () => {
    const control = new OrbitControl()
    control.beginDrag(still)
    control.drag(0, H * 10, W, H, 0.1)
    expect(control.view.lift).toBe(CONTROLS.maxLift)
    control.drag(0, -H * 10, W, H, 0.2)
    expect(control.view.lift).toBe(CONTROLS.minLift)
  })

  it('после быстрого жеста докручивает по инерции и останавливается', () => {
    const control = new OrbitControl()
    control.beginDrag(still)
    const end = swipe(control, -300, 6)
    control.endDrag(true, end)
    const released = control.view.yaw

    expect(control.isMoving).toBe(true)
    for (let i = 0; i < 600; i += 1) control.step(1 / 60)
    expect(control.view.yaw).toBeGreaterThan(released)
    expect(control.isMoving).toBe(false)
  })

  it('без инерции при «уменьшить движение» и если палец остановился перед отпусканием', () => {
    const reduced = new OrbitControl()
    reduced.beginDrag(still)
    reduced.endDrag(false, swipe(reduced, -300, 6))
    expect(reduced.isMoving).toBe(false)

    const paused = new OrbitControl()
    paused.beginDrag(still)
    const end = swipe(paused, -300, 6)
    paused.endDrag(true, end + 0.5)
    expect(paused.isMoving).toBe(false)
  })

  it('облёт возвращается плавно после паузы', () => {
    const control = new OrbitControl()
    control.beginDrag(still)
    control.endDrag(false, 0)

    control.step(CONTROLS.resumeDelay - 0.1)
    expect(control.view.autoWeight).toBe(0)
    control.step(CONTROLS.resumeDuration / 2 + 0.1)
    expect(control.view.autoWeight).toBeGreaterThan(0.2)
    expect(control.view.autoWeight).toBeLessThan(0.8)
    control.step(CONTROLS.resumeDuration)
    expect(control.view.autoWeight).toBe(1)
  })
})
