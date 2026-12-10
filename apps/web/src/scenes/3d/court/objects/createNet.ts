import {
  CanvasTexture,
  CatmullRomCurve3,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  TubeGeometry,
  Vector3,
} from 'three'
import type { Disposer } from '../../core/Disposer'
import { COLORS, COURT, NET } from '../courtConfig'
import { drawNetMesh } from '../textures'

/**
 * Сетка — как настоящая: провисает к центру (1,07 м у стоек, 0,914 м в
 * середине), сплетена из ячеек, сверху белый трос.
 *
 * Полотно стоит поперёк корта, в плоскости YZ на x = 0.
 */

const span = COURT.doublesWidth + NET.postOffset * 2

/** Высота верха сетки в точке z: парабола от стойки к центру. */
const topHeightAt = (z: number): number => {
  const t = z / (span / 2)
  return NET.centerHeight + (NET.postHeight - NET.centerHeight) * t * t
}

export const createNet = (disposer: Disposer): Group => {
  const group = new Group()

  // Плоскость с делениями по ширине: верхние вершины опускаем по параболе.
  const segments = 48
  const geometry = disposer.track(new PlaneGeometry(span, 1, segments, 1))
  const position = geometry.attributes.position!
  for (let i = 0; i < position.count; i += 1) {
    const z = position.getX(i)
    const isTop = position.getY(i) > 0
    position.setY(i, isTop ? topHeightAt(z) : 0)
  }
  position.needsUpdate = true
  geometry.computeVertexNormals()

  const mesh = disposer.track(new CanvasTexture(drawNetMesh()))
  mesh.wrapS = RepeatWrapping
  mesh.wrapT = RepeatWrapping
  mesh.repeat.set(span / NET.cell, NET.postHeight / NET.cell)

  const net = new Mesh(
    geometry,
    disposer.track(
      new MeshStandardMaterial({
        color: COLORS.net,
        alphaMap: mesh,
        // alphaTest вместо полупрозрачности: ячейки либо есть, либо нет.
        // Так сетка не путает порядок отрисовки с мячом за ней.
        alphaTest: 0.35,
        side: DoubleSide,
        roughness: 0.9,
      }),
    ),
  )
  net.rotation.y = Math.PI / 2
  group.add(net)

  // Трос по верху — трубка вдоль той же параболы.
  const cordPoints = Array.from({ length: 17 }, (_, i) => {
    const z = -span / 2 + (span * i) / 16
    return new Vector3(0, topHeightAt(z), z)
  })
  const cord = new Mesh(
    disposer.track(new TubeGeometry(new CatmullRomCurve3(cordPoints), 48, NET.cordRadius, 6)),
    disposer.track(new MeshStandardMaterial({ color: COLORS.netCord, roughness: 0.5 })),
  )
  cord.castShadow = true
  group.add(cord)

  const postGeometry = disposer.track(
    new CylinderGeometry(NET.postRadius, NET.postRadius, NET.postHeight, 12),
  )
  const postMaterial = disposer.track(
    new MeshStandardMaterial({ color: COLORS.post, metalness: 0.6, roughness: 0.35 }),
  )
  for (const side of [-1, 1]) {
    const post = new Mesh(postGeometry, postMaterial)
    post.position.set(0, NET.postHeight / 2, side * (span / 2))
    post.castShadow = true
    group.add(post)
  }

  return group
}
