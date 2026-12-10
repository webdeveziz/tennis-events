import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Points,
  PointsMaterial,
} from 'three'
import type { Disposer } from '../../core/Disposer'
import { DUST, FLOODLIGHTS } from '../courtConfig'
import { drawSoftDot, seededRandom } from '../textures'

/**
 * Пылинки в свете прожекторов — едва заметные точки, медленно плывущие
 * над кортом. Мелочь, но именно она делает воздух «настоящим».
 */
export interface Dust {
  points: Points
  update(time: number): void
}

export const createDust = (disposer: Disposer): Dust => {
  const random = seededRandom(11)
  const positions = new Float32Array(DUST.count * 3)
  for (let i = 0; i < DUST.count; i += 1) {
    positions[i * 3] = (random() - 0.5) * DUST.spread.x
    positions[i * 3 + 1] = 0.5 + random() * DUST.spread.y
    positions[i * 3 + 2] = (random() - 0.5) * DUST.spread.z
  }

  const geometry = disposer.track(new BufferGeometry())
  geometry.setAttribute('position', new BufferAttribute(positions, 3))

  const sprite = disposer.track(new CanvasTexture(drawSoftDot()))
  const points = new Points(
    geometry,
    disposer.track(
      new PointsMaterial({
        color: FLOODLIGHTS.color,
        map: sprite,
        size: DUST.size,
        sizeAttenuation: true,
        transparent: true,
        opacity: DUST.opacity,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
    ),
  )

  return {
    points,
    // Всё облако медленно дрейфует и покачивается — без пересчёта каждой точки.
    update: (time) => {
      points.rotation.y = time * DUST.drift * 0.05
      points.position.y = Math.sin(time * DUST.drift) * 0.4
    },
  }
}
