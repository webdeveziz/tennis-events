import { describe, expect, it } from 'vitest'
import { BALL, NET, RALLY } from '../courtConfig'
import { ballStateAt, lastBounceAt } from '../rally'

const shot = RALLY.shotDuration

describe('ballStateAt', () => {
  it('удар начинается у игрока на высоте удара', () => {
    const state = ballStateAt(0)
    expect(state.x).toBeCloseTo(-RALLY.hitterX)
    expect(state.y).toBeCloseTo(RALLY.hitHeight)
    expect(state.direction).toBe(1)
  })

  it('мяч касается корта в точке отскока', () => {
    const state = ballStateAt(shot * RALLY.bounceAt)
    expect(state.x).toBeCloseTo(RALLY.bounceX)
    expect(state.y).toBeCloseTo(BALL.radius)
  })

  it('следующий удар летит обратно', () => {
    const state = ballStateAt(shot * 1.01)
    expect(state.direction).toBe(-1)
    expect(state.x).toBeGreaterThan(RALLY.hitterX * 0.9)
  })

  it('мяч перелетает сетку, а не проходит сквозь неё', () => {
    // Ищем момент, когда мяч над сеткой (x меняет знак), и проверяем высоту.
    for (let t = 0; t < shot * 4; t += 0.002) {
      const now = ballStateAt(t)
      const next = ballStateAt(t + 0.002)
      if (Math.sign(now.x) !== Math.sign(next.x) && now.direction === next.direction) {
        expect(now.y - BALL.radius).toBeGreaterThan(NET.postHeight)
      }
    }
  })

  it('мяч никогда не уходит под покрытие', () => {
    for (let t = 0; t < shot * 6; t += 0.01) {
      expect(ballStateAt(t).y).toBeGreaterThanOrEqual(BALL.radius - 1e-9)
    }
  })

  it('траектория непрерывна на стыке ударов', () => {
    const before = ballStateAt(shot - 1e-6)
    const after = ballStateAt(shot + 1e-6)
    expect(after.x).toBeCloseTo(before.x, 3)
    expect(after.y).toBeCloseTo(before.y, 3)
    expect(after.z).toBeCloseTo(before.z, 3)
  })
})

describe('lastBounceAt', () => {
  it('до первого отскока отскока нет', () => {
    expect(lastBounceAt(shot * RALLY.bounceAt * 0.5)).toBeNull()
  })

  it('совпадает с точкой, где мяч коснулся корта', () => {
    const time = shot * RALLY.bounceAt + 0.2
    const bounce = lastBounceAt(time)!
    const touch = ballStateAt(shot * RALLY.bounceAt)
    expect(bounce.x).toBeCloseTo(touch.x)
    expect(bounce.z).toBeCloseTo(touch.z)
    expect(bounce.age).toBeCloseTo(0.2)
  })

  it('на следующем ударе отскок на другой половине', () => {
    const bounce = lastBounceAt(shot * (1 + RALLY.bounceAt) + 0.01)!
    expect(bounce.x).toBeCloseTo(-RALLY.bounceX)
  })
})
