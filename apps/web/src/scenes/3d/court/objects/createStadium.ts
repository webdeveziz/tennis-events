import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
} from 'three'
import type { Disposer } from '../../core/Disposer'
import { COLORS, FLOODLIGHTS, STADIUM } from '../courtConfig'
import { boards, stands, towerPositions } from '../layout'
import { drawBoard, drawFloodPanel } from '../textures'

/**
 * Стадион: рекламные борта, трибуны ступенями, парапет, вышки прожекторов.
 *
 * Трибуны — четыре стороны, у каждой ряды-ступени. Каждая ступень — коробка
 * от земли до высоты ряда; все они — одна и та же геометрия 1×1×1,
 * растянутая масштабом. Углы между сторонами открыты: там вышки.
 */
export const createStadium = (disposer: Disposer): Group => {
  const group = new Group()
  const unitBox = disposer.track(new BoxGeometry(1, 1, 1))

  group.add(createBoards(disposer, unitBox))
  group.add(createStands(disposer, unitBox))
  group.add(createTowers(disposer))

  return group
}

/** Описание одной стороны трибун: вдоль какой оси идут ряды и куда они растут. */
interface Side {
  /** Длина стороны вдоль рядов. */
  length: number
  /** Ось, вдоль которой идут ряды: 'x' — боковые трибуны, 'z' — за задними линиями. */
  along: 'x' | 'z'
  /** Направление роста рядов от корта: +1 или −1 по второй оси. */
  outward: 1 | -1
  /** Где начинается первый ряд по второй оси. */
  start: number
}

const sides: Side[] = [
  { length: stands.halfX * 2, along: 'x', outward: 1, start: stands.halfZ },
  { length: stands.halfX * 2, along: 'x', outward: -1, start: -stands.halfZ },
  { length: stands.halfZ * 2, along: 'z', outward: 1, start: stands.halfX },
  { length: stands.halfZ * 2, along: 'z', outward: -1, start: -stands.halfX },
]

/** Центр ряда `row` стороны `side` по второй оси. */
export const rowCenter = (side: Side, row: number): number =>
  side.start + side.outward * (row + 0.5) * STADIUM.rowDepth

export { sides as standSides }
export type { Side as StandSide }

const placeAlong = (mesh: Mesh, side: Side, across: number, y: number) => {
  if (side.along === 'x') mesh.position.set(0, y, across)
  else mesh.position.set(across, y, 0)
}

const scaleAlong = (mesh: Mesh, side: Side, length: number, height: number, depth: number) => {
  if (side.along === 'x') mesh.scale.set(length, height, depth)
  else mesh.scale.set(depth, height, length)
}

const createStands = (disposer: Disposer, unitBox: BoxGeometry): Group => {
  const group = new Group()
  const standMaterial = disposer.track(
    new MeshStandardMaterial({ color: COLORS.stand, roughness: 0.95 }),
  )
  const edgeMaterial = disposer.track(
    new MeshStandardMaterial({ color: COLORS.standEdge, roughness: 0.9 }),
  )

  for (const side of sides) {
    for (let row = 0; row < STADIUM.rows; row += 1) {
      const height = (row + 1) * STADIUM.rowRise
      const step = new Mesh(unitBox, row % 2 === 0 ? standMaterial : edgeMaterial)
      scaleAlong(step, side, side.length, height, STADIUM.rowDepth)
      placeAlong(step, side, rowCenter(side, row), height / 2)
      step.castShadow = true
      step.receiveShadow = true
      group.add(step)
    }

    // Парапет — стенка за последним рядом.
    const parapetHeight = stands.height + STADIUM.parapet
    const parapet = new Mesh(unitBox, edgeMaterial)
    scaleAlong(parapet, side, side.length, parapetHeight, 0.4)
    placeAlong(parapet, side, side.start + side.outward * (stands.depth + 0.2), parapetHeight / 2)
    parapet.castShadow = true
    parapet.receiveShadow = true
    group.add(parapet)
  }

  return group
}

/**
 * Рекламные LED-борта вокруг зоны за линиями. Текстура светится сама
 * (emissive) — на закате борта ярче окружения, как настоящие экраны.
 */
const createBoards = (disposer: Disposer, unitBox: BoxGeometry): Group => {
  const group = new Group()

  const boardFor = (length: number) => {
    const texture = disposer.track(new CanvasTexture(drawBoard(STADIUM.boardText)))
    texture.colorSpace = SRGBColorSpace
    texture.wrapS = RepeatWrapping
    // Одна картинка на ~12 м борта, сколько поместится.
    texture.repeat.set(Math.max(1, Math.round(length / 12)), 1)
    return disposer.track(
      new MeshStandardMaterial({
        color: '#ffffff',
        map: texture,
        emissive: '#ffffff',
        emissiveMap: texture,
        emissiveIntensity: 0.55,
        roughness: 0.4,
      }),
    )
  }

  const longMaterial = boardFor(boards.halfX * 2)
  const shortMaterial = boardFor(boards.halfZ * 2)
  const frameMaterial = disposer.track(new MeshStandardMaterial({ color: COLORS.board }))
  const thickness = 0.15
  const h = STADIUM.boardHeight

  const panels: Array<[number, number, number, number, MeshStandardMaterial]> = [
    // [размер X, размер Z, центр X, центр Z, материал лица]
    [boards.halfX * 2, thickness, 0, boards.halfZ, longMaterial],
    [boards.halfX * 2, thickness, 0, -boards.halfZ, longMaterial],
    [thickness, boards.halfZ * 2, boards.halfX, 0, shortMaterial],
    [thickness, boards.halfZ * 2, -boards.halfX, 0, shortMaterial],
  ]

  for (const [sizeX, sizeZ, x, z, face] of panels) {
    // Лицевая сторона — та, что смотрит в корт; у коробки это одна из шести граней.
    const facesCourtAlongZ = sizeZ === thickness
    const materials = Array.from({ length: 6 }, () => frameMaterial)
    if (facesCourtAlongZ) materials[z > 0 ? 5 : 4] = face
    else materials[x > 0 ? 1 : 0] = face

    const board = new Mesh(unitBox, materials)
    board.scale.set(sizeX, h, sizeZ)
    board.position.set(x, h / 2, z)
    board.castShadow = true
    board.receiveShadow = true
    group.add(board)
  }

  return group
}

/** Вышки прожекторов в углах: столб и панель ламп, развёрнутая к корту. */
const createTowers = (disposer: Disposer): Group => {
  const group = new Group()

  const poleGeometry = disposer.track(new CylinderGeometry(0.35, 0.55, FLOODLIGHTS.height, 10))
  const poleMaterial = disposer.track(
    new MeshStandardMaterial({ color: COLORS.tower, metalness: 0.5, roughness: 0.6 }),
  )
  const headGeometry = disposer.track(
    new BoxGeometry(FLOODLIGHTS.panelWidth, FLOODLIGHTS.panelHeight, 0.4),
  )

  const panelTexture = disposer.track(new CanvasTexture(drawFloodPanel()))
  panelTexture.colorSpace = SRGBColorSpace
  const lampMaterial = disposer.track(
    new MeshStandardMaterial({
      color: '#15181c',
      emissive: FLOODLIGHTS.color,
      emissiveMap: panelTexture,
      emissiveIntensity: FLOODLIGHTS.intensity,
    }),
  )
  // Лампы только на лицевой грани (+z после поворота к корту), остальное — корпус.
  const headMaterials = [
    poleMaterial,
    poleMaterial,
    poleMaterial,
    poleMaterial,
    lampMaterial,
    poleMaterial,
  ]

  for (const [x, z] of towerPositions) {
    const pole = new Mesh(poleGeometry, poleMaterial)
    pole.position.set(x, FLOODLIGHTS.height / 2, z)
    pole.castShadow = true
    group.add(pole)

    const head = new Mesh(headGeometry, headMaterials)
    head.position.set(x, FLOODLIGHTS.height + FLOODLIGHTS.panelHeight / 2, z)
    head.lookAt(0, 0, 0)
    group.add(head)
  }

  return group
}
