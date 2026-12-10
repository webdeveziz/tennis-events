import {
  BackSide,
  Color,
  MathUtils,
  Mesh,
  PMREMGenerator,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
} from 'three'
import type { Texture, WebGLRenderer } from 'three'
import type { Disposer } from '../../core/Disposer'
import { SKY } from '../courtConfig'

/**
 * Закатное небо и освещение от него.
 *
 * Небо — изнутри огромной сферы, раскрашенной шейдером: от глубокого
 * синего в зените через сиреневый к оранжевому свечению у горизонта, с
 * тёплым ореолом в стороне солнца. Цвета заданы явно в конфиге — так
 * закат выглядит ровно так, как задумано, при любой цветокоррекции.
 *
 * Из того же неба строится карта окружения (environment map): материалы
 * отражают и подсвечиваются именно этим закатом. Без неё металл стоек и
 * покрытие выглядели бы пластиковыми.
 */

export interface SkyRig {
  sky: Mesh
  sunDirection: Vector3
  environment: Texture
}

export const sunDirectionFor = (elevationDeg: number, azimuthDeg: number): Vector3 =>
  new Vector3().setFromSphericalCoords(
    1,
    MathUtils.degToRad(90 - elevationDeg),
    MathUtils.degToRad(azimuthDeg),
  )

const vertexShader = /* glsl */ `
  varying vec3 vDirection;
  void main() {
    vDirection = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const fragmentShader = /* glsl */ `
  uniform vec3 uZenith;
  uniform vec3 uMiddle;
  uniform vec3 uHorizon;
  uniform vec3 uSunColor;
  uniform vec3 uSunDirection;
  uniform float uSunGlow;
  varying vec3 vDirection;

  void main() {
    float h = clamp(vDirection.y, 0.0, 1.0);
    // Два перехода: горизонт → середина у самой земли, середина → зенит выше.
    vec3 color = mix(uHorizon, uMiddle, smoothstep(0.0, 0.18, h));
    color = mix(color, uZenith, smoothstep(0.12, 0.7, h));
    // Ореол солнца: чем ближе направление к солнцу, тем теплее и ярче.
    float toSun = max(dot(normalize(vDirection), uSunDirection), 0.0);
    color += uSunColor * pow(toSun, 6.0) * uSunGlow;
    color += uSunColor * pow(toSun, 64.0) * uSunGlow * 1.5;
    // Ниже горизонта — темнее: туда всё равно смотрят только сквозь щели трибун.
    color *= mix(0.35, 1.0, smoothstep(-0.1, 0.0, vDirection.y));
    gl_FragColor = vec4(color, 1.0);
  }
`

export const createSky = (disposer: Disposer, renderer: WebGLRenderer): SkyRig => {
  const sunDirection = sunDirectionFor(SKY.sunElevation, SKY.sunAzimuth)

  const geometry = disposer.track(new SphereGeometry(SKY.scale, 32, 16))
  const material = disposer.track(
    new ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uZenith: { value: new Color(SKY.zenith) },
        uMiddle: { value: new Color(SKY.middle) },
        uHorizon: { value: new Color(SKY.horizon) },
        uSunColor: { value: new Color(SKY.sunGlowColor) },
        uSunDirection: { value: sunDirection },
        uSunGlow: { value: SKY.sunGlow },
      },
      // Смотрим на сферу изнутри.
      side: BackSide,
      depthWrite: false,
    }),
  )
  const sky = new Mesh(geometry, material)

  // Карта окружения: рендерим одно небо в отдельной сцене и сворачиваем
  // результат в текстуру, удобную для освещения (PMREM).
  const pmrem = new PMREMGenerator(renderer)
  const skyScene = new Scene()
  skyScene.add(new Mesh(geometry, material))
  const target = disposer.track(pmrem.fromScene(skyScene))
  pmrem.dispose()

  return { sky, sunDirection, environment: target.texture }
}
