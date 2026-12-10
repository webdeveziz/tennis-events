import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  RingGeometry,
  SphereGeometry,
  SRGBColorSpace,
  Vector3,
} from 'three'
import type { Disposer } from '../../core/Disposer'
import { BALL, BOUNCE_MARK, TRAIL } from '../courtConfig'
import { ballStateAt, lastBounceAt } from '../rally'
import { drawBallSeam } from '../textures'

/**
 * Мяч, шлейф за ним и круг от отскока.
 *
 * Все три считаются из одной функции времени `ballStateAt` — без
 * накопленного состояния. Шлейф — это просто положения мяча в недавнем
 * прошлом, поэтому он верен и в статичном кадре, и после паузы.
 */

export interface BallRig {
  ball: Mesh
  trail: Mesh
  bounceMark: Mesh<RingGeometry, MeshBasicMaterial>
  update(time: number, cameraPosition: Vector3): void
}

export const createBall = (disposer: Disposer): BallRig => {
  const seam = disposer.track(new CanvasTexture(drawBallSeam()))
  seam.colorSpace = SRGBColorSpace

  const ball = new Mesh(
    disposer.track(new SphereGeometry(BALL.radius, 32, 16)),
    // Войлок мяча матовый — никаких бликов.
    disposer.track(new MeshStandardMaterial({ map: seam, roughness: 1 })),
  )
  ball.castShadow = true

  const trail = createTrail(disposer)
  const bounceMark = createBounceMark(disposer)

  return {
    ball,
    trail: trail.mesh,
    bounceMark,
    update(time, cameraPosition) {
      const state = ballStateAt(time)
      ball.position.set(state.x, state.y, state.z)
      ball.rotation.z = -state.direction * time * BALL.spin * Math.PI * 2

      trail.update(time, cameraPosition)

      const bounce = lastBounceAt(time)
      if (bounce && bounce.age < BOUNCE_MARK.lifetime) {
        const t = bounce.age / BOUNCE_MARK.lifetime
        bounceMark.visible = true
        bounceMark.position.set(bounce.x, 0.012, bounce.z)
        bounceMark.scale.setScalar(0.2 + t * BOUNCE_MARK.maxRadius)
        bounceMark.material.opacity = BOUNCE_MARK.opacity * (1 - t) * (1 - t)
      } else {
        bounceMark.visible = false
      }
    },
  }
}

/**
 * Шлейф — лента из треугольников вдоль недавнего пути мяча. Каждый кадр
 * лента разворачивается лицом к камере (иначе сбоку она превращалась бы в
 * нитку) и сужается к хвосту. Аддитивное смешивание: лента не закрывает
 * то, что за ней, а подсвечивает — как след света на длинной выдержке.
 */
const createTrail = (disposer: Disposer) => {
  const count = TRAIL.points
  const positions = new Float32Array(count * 2 * 3)
  const colors = new Float32Array(count * 2 * 3)
  const indices: number[] = []
  for (let i = 0; i < count - 1; i += 1) {
    const a = i * 2
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
  }

  const geometry = disposer.track(new BufferGeometry())
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  geometry.setAttribute('color', new BufferAttribute(colors, 3))
  geometry.setIndex(indices)

  const mesh = new Mesh(
    geometry,
    disposer.track(
      new MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      }),
    ),
  )
  // Вершины меняются каждый кадр — пересчитывать рамку для отсечения незачем.
  mesh.frustumCulled = false

  const base = new Color(TRAIL.color)
  const points = Array.from({ length: count }, () => new Vector3())
  const toCamera = new Vector3()
  const direction = new Vector3()
  const side = new Vector3()

  const update = (time: number, cameraPosition: Vector3) => {
    for (let i = 0; i < count; i += 1) {
      const state = ballStateAt(Math.max(0, time - i * TRAIL.step))
      points[i]!.set(state.x, state.y, state.z)
    }

    for (let i = 0; i < count; i += 1) {
      const current = points[i]!
      const next = points[Math.min(i + 1, count - 1)]!
      const prev = points[Math.max(i - 1, 0)]!
      direction.subVectors(prev, next)
      toCamera.subVectors(cameraPosition, current)
      side.crossVectors(direction, toCamera).normalize()

      const fade = 1 - i / (count - 1)
      side.multiplyScalar((TRAIL.width / 2) * fade)

      const v = i * 2 * 3
      positions[v] = current.x + side.x
      positions[v + 1] = current.y + side.y
      positions[v + 2] = current.z + side.z
      positions[v + 3] = current.x - side.x
      positions[v + 4] = current.y - side.y
      positions[v + 5] = current.z - side.z

      // При аддитивном смешивании «прозрачность» — это яркость цвета.
      const glow = fade * fade * TRAIL.opacity
      for (const offset of [0, 3]) {
        colors[v + offset] = base.r * glow
        colors[v + offset + 1] = base.g * glow
        colors[v + offset + 2] = base.b * glow
      }
    }

    geometry.attributes.position!.needsUpdate = true
    geometry.attributes.color!.needsUpdate = true
  }

  return { mesh, update }
}

/** Расходящийся круг на покрытии в точке отскока — как пыль от удара. */
const createBounceMark = (disposer: Disposer): Mesh<RingGeometry, MeshBasicMaterial> => {
  const geometry = disposer.track(new RingGeometry(0.75, 1, 40))
  geometry.rotateX(-Math.PI / 2)

  const mark = new Mesh(
    geometry,
    disposer.track(
      new MeshBasicMaterial({
        color: BOUNCE_MARK.color,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    ),
  )
  mark.visible = false
  return mark
}
