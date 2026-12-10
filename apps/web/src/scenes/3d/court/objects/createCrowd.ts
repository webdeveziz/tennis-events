import {
  CapsuleGeometry,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  SphereGeometry,
} from 'three'
import type { BufferGeometry } from 'three'
import type { Disposer } from '../../core/Disposer'
import { CROWD, STADIUM } from '../courtConfig'
import { seededRandom } from '../textures'
import { rowCenter, standSides } from './createStadium'

/**
 * Зрители на трибунах — тысячи фигур двумя вызовами отрисовки.
 *
 * InstancedMesh рисует одну и ту же геометрию много раз с разными
 * положениями и цветами за один проход. Отдельный Mesh на каждого зрителя
 * стоил бы тысячи вызовов отрисовки на кадр — сцена встала бы колом.
 * Тела и головы — два таких меша: одно тело с футболкой, одна голова.
 *
 * Движение считает видеокарта, а не JavaScript: в шейдер дописаны строки,
 * которые поднимают фигуру в зависимости от времени и её места на
 * стадионе. Отсюда лёгкое покачивание каждого и «волна», которая обходит
 * стадион по кругу. Процессор в анимации зрителей не участвует вовсе.
 */

/** Высота тела от ступени до плеч — голова сидит сверху. */
const BODY_HEIGHT = 0.78
const HEAD_RADIUS = 0.115

export interface Crowd {
  group: Group
  /** Время для шейдера. Сцена обновляет его каждый кадр. */
  setTime(time: number): void
}

type Uniforms = Record<string, { value: number }>

/**
 * Материал с «живым» шейдером. Для тела фигура вытягивается при вставании
 * (поднятые руки), голова же просто поднимается на ту же высоту, что и
 * верх вытянутого тела, — иначе она осталась бы внутри.
 */
const createCrowdMaterial = (
  disposer: Disposer,
  uniforms: Uniforms,
  part: 'body' | 'head',
): MeshStandardMaterial => {
  const material = disposer.track(new MeshStandardMaterial({ roughness: 0.9 }))

  const stretch =
    part === 'body'
      ? 'transformed.y *= 1.0 + wave * 0.9;'
      : `transformed.y += wave * 0.9 * ${BODY_HEIGHT.toFixed(3)};`

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uIdleAmp;
        uniform float uIdleSpeed;
        uniform float uWaveAmp;
        uniform float uWaveSpeed;
        uniform float uWaveSharp;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        // Где на стадионе сидит этот зритель — из его матрицы экземпляра.
        vec3 seatPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        // Своя фаза у каждого — иначе стадион качался бы в такт, как один человек.
        float idle = sin(uTime * uIdleSpeed + seatPos.x * 1.7 + seatPos.z * 2.3) * uIdleAmp;
        // Волна: угол места вокруг центра стадиона против бегущего угла волны.
        float angle = atan(seatPos.z, seatPos.x);
        float wave = pow(max(0.0, cos(angle - uTime * uWaveSpeed)), uWaveSharp) * uWaveAmp;
        ${stretch}
        transformed.y += idle + wave;`,
      )
  }
  // Без ключа Three.js мог бы взять из кеша программу без наших правок.
  material.customProgramCacheKey = () => `crowd-${part}`

  return material
}

const createInstances = (
  geometry: BufferGeometry,
  material: MeshStandardMaterial,
  seats: Array<[number, number, number]>,
  colorFor: () => string,
): InstancedMesh => {
  const mesh = new InstancedMesh(geometry, material, seats.length)
  const matrix = new Matrix4()
  const color = new Color()

  seats.forEach(([x, y, z], index) => {
    mesh.setMatrixAt(index, matrix.makeTranslation(x, y, z))
    mesh.setColorAt(index, color.set(colorFor()))
  })
  mesh.instanceMatrix.needsUpdate = true
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true

  // Фигуры двигает шейдер, и рамка, по которой Three.js решает «в кадре ли
  // объект», об этом не знает. Проще не отсекать: зрители почти всегда в кадре.
  mesh.frustumCulled = false
  mesh.receiveShadow = true
  return mesh
}

export const createCrowd = (disposer: Disposer, share: number): Crowd => {
  const random = seededRandom(42)
  const occupancy = CROWD.occupancy * share

  const seats: Array<[number, number, number]> = []
  for (const side of standSides) {
    for (let row = 0; row < STADIUM.rows; row += 1) {
      const across = rowCenter(side, row)
      const y = (row + 1) * STADIUM.rowRise
      const count = Math.floor(side.length / CROWD.seatSpacing)

      for (let seat = 0; seat < count; seat += 1) {
        if (random() > occupancy) continue
        const along = -side.length / 2 + (seat + 0.5) * CROWD.seatSpacing
        // Небольшой разброс: люди сидят не по линейке.
        const jitter = (random() - 0.5) * 0.12
        seats.push(side.along === 'x' ? [along + jitter, y, across] : [across, y, along + jitter])
      }
    }
  }

  const uniforms: Uniforms = {
    uTime: { value: 0 },
    uIdleAmp: { value: CROWD.idleAmplitude },
    uIdleSpeed: { value: CROWD.idleSpeed },
    uWaveAmp: { value: CROWD.waveAmplitude },
    uWaveSpeed: { value: CROWD.waveSpeed },
    uWaveSharp: { value: CROWD.waveSharpness },
  }

  // Опорная точка — у ног, а не в центре: так фигура стоит на ступени.
  const bodyGeometry = disposer.track(new CapsuleGeometry(0.2, BODY_HEIGHT - 0.4, 3, 8))
  bodyGeometry.translate(0, BODY_HEIGHT / 2, 0)
  const headGeometry = disposer.track(new SphereGeometry(HEAD_RADIUS, 10, 8))
  headGeometry.translate(0, BODY_HEIGHT + HEAD_RADIUS * 0.8, 0)

  const pick = (palette: readonly string[]) => () => palette[Math.floor(random() * palette.length)]!

  const group = new Group()
  group.add(
    createInstances(
      bodyGeometry,
      createCrowdMaterial(disposer, uniforms, 'body'),
      seats,
      pick(CROWD.shirtColors),
    ),
    createInstances(
      headGeometry,
      createCrowdMaterial(disposer, uniforms, 'head'),
      seats,
      pick(CROWD.skinColors),
    ),
  )

  return {
    group,
    setTime: (time) => {
      uniforms.uTime!.value = time
    },
  }
}
