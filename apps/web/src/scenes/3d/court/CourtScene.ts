import {
  ACESFilmicToneMapping,
  DirectionalLight,
  Fog,
  HemisphereLight,
  PCFSoftShadowMap,
  PerspectiveCamera,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { Disposer } from '../core/Disposer'
import { BLOOM, CAMERA, FOG, LIGHT, QUALITY, RENDER, SKY } from './courtConfig'
import type { BallRig } from './objects/createBall'
import { createBall } from './objects/createBall'
import { createCourt } from './objects/createCourt'
import type { Crowd } from './objects/createCrowd'
import { createCrowd } from './objects/createCrowd'
import type { Dust } from './objects/createDust'
import { createDust } from './objects/createDust'
import { createNet } from './objects/createNet'
import { createSky, sunDirectionFor } from './objects/createSky'
import { createStadium } from './objects/createStadium'
import type { QualityLevel, QualitySettings } from './quality'
import { autoOffsetAt, cameraPositionAt } from './cameraPath'
import { CourtControls } from './CourtControls'
import { OrbitControl } from './orbitControl'
import { ballStateAt } from './rally'

export interface CourtSceneOptions {
  reducedMotion: boolean
  quality: QualityLevel
  /** Пользователь впервые взялся за стадион — можно убрать подсказку «потяните». */
  onFirstInteraction?: () => void
}

/**
 * Сцена главной страницы: теннисный стадион на закате, матч в разгаре.
 *
 * Это обычный класс, а не React-компонент. Снаружи с ним делают ровно
 * четыре вещи: создают, сообщают размер, сообщают, видна ли сцена, и
 * уничтожают. Как она устроена внутри, React не знает.
 *
 * Стадион можно повернуть мышью или пальцем (CourtControls → OrbitControl):
 * пока пользователь крутит его или он докручивается по инерции, кадры
 * рисуются, даже если собственная анимация выключена.
 *
 * Анимация крутится, только когда в ней есть смысл:
 *  - вкладка открыта (`document.hidden` — нет);
 *  - баннер на экране, а не прокручен далеко вниз;
 *  - пользователь не просил систему уменьшить движение.
 * В остальное время requestAnimationFrame не запрашивается вовсе, и сцена
 * не тратит ни батарею, ни видеокарту.
 *
 * Канвас сцена создаёт сама. Так в StrictMode (где React монтирует
 * компонент дважды) у каждой сцены свой канвас и свой WebGL-контекст.
 */
export class CourtScene {
  readonly canvas: HTMLCanvasElement

  private readonly renderer: WebGLRenderer
  private readonly scene = new Scene()
  private readonly camera: PerspectiveCamera
  private readonly disposer = new Disposer()
  private readonly quality: QualitySettings
  private readonly composer: EffectComposer | null = null
  private readonly bloom: UnrealBloomPass | null = null
  private readonly output: OutputPass | null = null

  private readonly ball: BallRig
  private readonly crowd: Crowd
  private readonly dust: Dust | null = null

  private readonly control = new OrbitControl()
  private readonly controls: CourtControls
  private onFirstInteraction: (() => void) | undefined

  private reducedMotion: boolean
  private inView = true
  private hasSize = false
  /** Доля «широкости» кадра: 1 — десктоп, 0 — телефон. Влияет на композицию. */
  private wideShare = 1
  private width = 0
  private height = 0

  private frameId: number | null = null
  /** Подряд идущие слишком дорогие кадры — см. watchFrameCost. */
  private slowFrames = 0
  /** Устройство не тянет анимацию — показываем статичный кадр. */
  private tooSlow = false
  private lastTimestamp: number | null = null
  /** Время сцены. Копится только пока анимация идёт — после паузы всё продолжится с того же места. */
  private elapsed = 0

  private readonly target = new Vector3()

  /** Бросает исключение, если WebGL недоступен, — вызывающий оставит заглушку. */
  constructor(options: CourtSceneOptions) {
    this.reducedMotion = options.reducedMotion
    this.quality = QUALITY[options.quality]

    this.canvas = document.createElement('canvas')
    this.renderer = new WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    })
    // Киношная цветокоррекция: яркое солнце не выгорает в белое пятно,
    // тени не проваливаются в чёрное.
    this.renderer.toneMapping = ACESFilmicToneMapping
    this.renderer.toneMappingExposure = LIGHT.exposure
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = PCFSoftShadowMap

    this.camera = new PerspectiveCamera(CAMERA.fov, 1, CAMERA.near, CAMERA.far)

    // Небо, окружение и туман — атмосфера.
    const sky = createSky(this.disposer, this.renderer)
    this.scene.add(sky.sky)
    this.scene.environment = sky.environment
    this.scene.environmentIntensity = LIGHT.environmentIntensity
    this.scene.fog = new Fog(FOG.color, FOG.near, FOG.far)

    this.addLights()

    const anisotropy = this.renderer.capabilities.getMaxAnisotropy()
    this.scene.add(createCourt(this.disposer, anisotropy))
    this.scene.add(createNet(this.disposer))
    this.scene.add(createStadium(this.disposer))

    this.crowd = createCrowd(this.disposer, this.quality.crowdShare)
    this.scene.add(this.crowd.group)

    this.ball = createBall(this.disposer)
    this.scene.add(this.ball.ball, this.ball.trail, this.ball.bounceMark)

    if (this.quality.dust) {
      this.dust = createDust(this.disposer)
      this.scene.add(this.dust.points)
    }

    // Свечение — отдельным проходом поверх кадра. Только на мощных устройствах.
    if (this.quality.bloom) {
      this.composer = new EffectComposer(this.renderer)
      this.composer.addPass(new RenderPass(this.scene, this.camera))
      this.bloom = new UnrealBloomPass(
        new Vector2(1, 1),
        BLOOM.strength,
        BLOOM.radius,
        BLOOM.threshold,
      )
      this.composer.addPass(this.bloom)
      // Цветокоррекция и перевод в sRGB — последним шагом, после свечения.
      this.output = new OutputPass()
      this.composer.addPass(this.output)
    }

    this.onFirstInteraction = options.onFirstInteraction
    this.controls = new CourtControls(this.canvas, this.control, {
      autoOffset: () => autoOffsetAt(this.sceneTime, this.reducedMotion),
      inertia: () => !this.reducedMotion,
      onChange: this.onControlChange,
    })

    document.addEventListener('visibilitychange', this.onVisibilityChange)
  }

  setSize(width: number, height: number, pixelRatio: number): void {
    if (width <= 0 || height <= 0) {
      this.hasSize = false
      this.syncLoop()
      return
    }

    this.hasSize = true
    this.width = width
    this.height = height

    const ratio = Math.min(pixelRatio, this.quality.maxPixelRatio)
    this.renderer.setPixelRatio(ratio)
    // false — не трогать CSS-размер канваса: им управляет разметка страницы.
    this.renderer.setSize(width, height, false)
    this.composer?.setPixelRatio(ratio)
    this.composer?.setSize(width, height)

    const aspect = width / height
    this.camera.aspect = aspect
    this.wideShare = Math.min(1, Math.max(0, (aspect - 1) / (CAMERA.wideAspect - 1)))
    this.applyComposition()

    // Без анимации кадр сам не перерисуется — рисуем его сейчас.
    if (this.frameId === null) this.renderFrame()
    this.syncLoop()
  }

  setReducedMotion(reducedMotion: boolean): void {
    this.reducedMotion = reducedMotion
    if (reducedMotion && this.hasSize) this.renderFrame()
    this.syncLoop()
  }

  setInView(inView: boolean): void {
    this.inView = inView
    this.syncLoop()
  }

  dispose(): void {
    this.stop()
    this.controls.dispose()
    document.removeEventListener('visibilitychange', this.onVisibilityChange)
    this.bloom?.dispose()
    this.output?.dispose()
    this.composer?.dispose()
    this.disposer.dispose()
    this.renderer.dispose()
    this.canvas.remove()
  }

  private addLights(): void {
    this.scene.add(
      new HemisphereLight(LIGHT.hemisphereSky, LIGHT.hemisphereGround, LIGHT.hemisphereIntensity),
    )

    const sun = new DirectionalLight(LIGHT.sunColor, LIGHT.sunIntensity)
    sun.position.copy(sunDirectionFor(LIGHT.sunShadowElevation, SKY.sunAzimuth)).multiplyScalar(80)
    sun.castShadow = true
    sun.shadow.mapSize.setScalar(this.quality.shadowMapSize)
    const range = LIGHT.shadowRange
    Object.assign(sun.shadow.camera, {
      left: -range,
      right: range,
      top: range,
      bottom: -range,
      near: 1,
      far: 200,
    })
    // Без сдвига поверхность затеняет сама себя полосками («shadow acne»).
    sun.shadow.bias = -0.0004
    sun.shadow.normalBias = 0.03
    this.scene.add(sun)

    // Прожекторы: сверху, холодный свет, без теней — заливает корт.
    const flood = new DirectionalLight(LIGHT.floodColor, LIGHT.floodIntensity)
    flood.position.set(0, 40, 6)
    this.scene.add(flood)
  }

  /**
   * Композиция кадра.
   *
   * Угол обзора: на узком экране по горизонтали видно мало, и корт бы не
   * поместился. Поэтому вертикальный угол растёт ровно настолько, чтобы по
   * горизонтали было не меньше `minHorizontalFov`. Камеру при этом не
   * отодвигаем — сзади ближняя трибуна, отъезд упёрся бы ей в спину.
   *
   * Сдвиг: камера та же — меняется только, какую часть её «плёнки» мы
   * видим (setViewOffset). На широком баннере кадр сдвигается так, что
   * корт уходит вправо от текста.
   */
  private applyComposition(): void {
    const aspect = this.width / this.height
    const toRad = Math.PI / 180
    const halfHorizontal = Math.atan(Math.tan((CAMERA.fov / 2) * toRad) * aspect)
    const minHalfHorizontal = (CAMERA.minHorizontalFov / 2) * toRad

    this.camera.fov =
      halfHorizontal >= minHalfHorizontal
        ? CAMERA.fov
        : Math.min(CAMERA.maxFov, (2 * Math.atan(Math.tan(minHalfHorizontal) / aspect)) / toRad)

    const shiftX = -CAMERA.wideShift * this.width * this.wideShare
    this.camera.setViewOffset(this.width, this.height, shiftX, 0, this.width, this.height)
    this.camera.updateProjectionMatrix()
  }

  /** Собственная анимация сцены: мяч, зрители, облёт камеры. */
  private get animates(): boolean {
    return !this.reducedMotion && !this.tooSlow
  }

  /** Нужны ли кадры: идёт анимация или пользователь крутит стадион. */
  private get shouldRun(): boolean {
    return (
      this.hasSize && this.inView && !document.hidden && (this.animates || this.control.isMoving)
    )
  }

  /** Время сцены: при «уменьшить движение» — всегда один и тот же кадр. */
  private get sceneTime(): number {
    return this.reducedMotion ? RENDER.staticFrameTime : this.elapsed
  }

  private syncLoop(): void {
    if (this.shouldRun) this.start()
    else this.stop()
  }

  private readonly onControlChange = (): void => {
    if (this.onFirstInteraction) {
      this.onFirstInteraction()
      this.onFirstInteraction = undefined
    }
    this.syncLoop()
  }

  private start(): void {
    if (this.frameId !== null) return
    this.lastTimestamp = null
    this.frameId = requestAnimationFrame(this.tick)
  }

  private stop(): void {
    if (this.frameId !== null) cancelAnimationFrame(this.frameId)
    this.frameId = null
  }

  private readonly tick = (timestamp: number): void => {
    if (this.lastTimestamp !== null) this.watchFrameInterval(timestamp - this.lastTimestamp)

    // Ограничение шага: после долгого кадра мяч не должен перескочить полкорта.
    const delta =
      this.lastTimestamp === null
        ? 0
        : Math.min((timestamp - this.lastTimestamp) / 1000, RENDER.maxFrameStep)
    this.lastTimestamp = timestamp
    // Пока крутят замерший стадион (слабое устройство, «уменьшить
    // движение»), время сцены стоит: двигается только камера.
    if (this.animates) this.elapsed += delta
    this.control.step(delta)

    this.renderFrame()
    this.frameId = this.shouldRun ? requestAnimationFrame(this.tick) : null
  }

  /**
   * Предохранитель от слабой видеокарты.
   *
   * Если WebGL работает программно (нет видеокарты, отключено ускорение,
   * удалённый рабочий стол), сцена выдаёт кадр в секунду: мяч прыгает
   * рывками, и это выглядит как поломка, а не как анимация. Поэтому, если
   * несколько кадров подряд пришли с большим интервалом, анимация
   * выключается насовсем, а на экране остаётся последний кадр — стадион
   * виден целиком, просто неподвижен.
   *
   * Мерим именно интервал между кадрами, а не время своего кода: рисует
   * видеокарта (или её программная замена) в отдельном процессе браузера,
   * и наш вызов отрисовки возвращается быстро, даже когда кадр готовится
   * секунду.
   */
  private watchFrameInterval(intervalMs: number): void {
    if (intervalMs < RENDER.slowFrameMs) {
      this.slowFrames = 0
      return
    }

    this.slowFrames += 1
    if (this.slowFrames >= RENDER.slowFramesToStop) this.tooSlow = true
  }

  private readonly onVisibilityChange = (): void => {
    this.syncLoop()
  }

  private renderFrame(): void {
    this.update(this.sceneTime)

    if (this.composer) this.composer.render()
    else this.renderer.render(this.scene, this.camera)
  }

  private update(time: number): void {
    this.updateCamera(time)
    this.ball.update(time, this.camera.position)
    this.crowd.setTime(time)
    this.dust?.update(time)
  }

  private updateCamera(time: number): void {
    // Траектория — в cameraPath.ts: там её проверяет тест на всём облёте.
    const position = cameraPositionAt(time, this.reducedMotion, this.control.view)
    this.camera.position.set(position.x, position.y, position.z)

    // Взгляд чуть-чуть следует за мячом — как оператор трансляции.
    const ball = ballStateAt(time)
    this.target.set(
      ball.x * CAMERA.followBall,
      CAMERA.targetY + ball.y * CAMERA.followBall * 0.3,
      ball.z * CAMERA.followBall,
    )
    this.camera.lookAt(this.target)
  }
}
