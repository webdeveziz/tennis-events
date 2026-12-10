import {
  CanvasTexture,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three'
import type { Disposer } from '../../core/Disposer'
import { COLORS, COURT } from '../courtConfig'
import { outer } from '../layout'
import { COURT_TEXTURE_MARGIN, drawCourtSurface, drawGrain } from '../textures'

/**
 * Земля, зона за линиями и корт с разметкой. Длинная ось корта — X, сетка на x = 0.
 *
 * Все плоскости — один квадрат 1×1, растянутый масштабом до нужного размера.
 */
export const createCourt = (disposer: Disposer, anisotropy: number): Group => {
  const group = new Group()

  const flat = disposer.track(new PlaneGeometry(1, 1))
  flat.rotateX(-Math.PI / 2)

  /** Зерно покрытия: одна текстура, разная плотность повтора для корта и зоны вокруг. */
  const makeGrain = (sizeX: number, sizeZ: number) => {
    const texture = disposer.track(new CanvasTexture(drawGrain()))
    texture.colorSpace = SRGBColorSpace
    texture.wrapS = RepeatWrapping
    texture.wrapT = RepeatWrapping
    texture.repeat.set(sizeX * COURT.grainPerMeter, sizeZ * COURT.grainPerMeter)
    // Анизотропная фильтрация: без неё зерно под острым углом к камере размывается в кашу.
    texture.anisotropy = anisotropy
    return texture
  }

  // Под всем стадионом и вокруг него — чтобы за трибунами не было дыры в никуда.
  const groundSize = Math.max(outer.halfX, outer.halfZ) * 2 + 400
  const ground = new Mesh(
    flat,
    disposer.track(new MeshStandardMaterial({ color: '#3a3f37', roughness: 1 })),
  )
  ground.scale.set(groundSize, 1, groundSize)
  ground.position.y = -0.01
  ground.receiveShadow = true
  group.add(ground)

  const runoffX = outer.halfX * 2
  const runoffZ = outer.halfZ * 2
  const runoff = new Mesh(
    flat,
    disposer.track(
      new MeshStandardMaterial({
        color: COLORS.runoff,
        map: makeGrain(runoffX, runoffZ),
        roughness: 0.92,
      }),
    ),
  )
  runoff.scale.set(runoffX, 1, runoffZ)
  runoff.receiveShadow = true
  group.add(runoff)

  // Корт с разметкой — одна текстура (почему не отдельные полоски — см. drawCourtSurface).
  const surface = disposer.track(new CanvasTexture(drawCourtSurface()))
  surface.colorSpace = SRGBColorSpace
  surface.anisotropy = anisotropy
  const courtX = COURT.length + COURT_TEXTURE_MARGIN * 2
  const courtZ = COURT.doublesWidth + COURT_TEXTURE_MARGIN * 2

  const court = new Mesh(
    flat,
    disposer.track(
      new MeshStandardMaterial({
        map: surface,
        roughness: 0.85,
        // Корт лежит почти в плоскости зоны вокруг. polygonOffset сдвигает его
        // к камере при сравнении глубины — иначе издалека плоскости мерцают.
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
    ),
  )
  court.scale.set(courtX, 1, courtZ)
  court.position.y = 0.003
  court.receiveShadow = true
  group.add(court)

  return group
}
