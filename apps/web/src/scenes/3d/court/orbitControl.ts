import { CONTROLS } from './courtConfig'

/**
 * Как пользователь повернул камеру. Чистое состояние без DOM и Three.js:
 * события мыши и пальца переводит в вызовы методов `CourtControls`, а
 * камера читает отсюда `view` (см. cameraPath.ts). Поэтому поведение
 * — инерцию, пределы, возврат облёта — можно проверить тестом.
 */

/** Сдвиг камеры от собственного облёта: поворот и подъём. */
export interface AutoOffset {
  yaw: number
  lift: number
}

/** Что пользователь сделал с камерой, в виде, понятном траектории. */
export interface OrbitView {
  /** Поворот вокруг корта, рад. 0 — с ближней трибуны. */
  yaw: number
  /** Подъём относительно обычной высоты облёта, м. */
  lift: number
  /**
   * Сила собственного облёта камеры по кругу: 1 — облетает как обычно, 0 —
   * стоит там, где её оставил пользователь. «Дыхание» по высоте этим не
   * выключается: оно медленное, под пальцем его не заметно, а если бы и его
   * переносить в положение пользователя, камера могла бы опуститься ниже
   * безопасной высоты.
   */
  autoWeight: number
}

export const IDLE_VIEW: OrbitView = { yaw: 0, lift: 0, autoWeight: 1 }

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** Плавное нарастание 0 → 1, без рывка в начале и в конце. */
const smoothstep = (x: number) => {
  const t = clamp(x, 0, 1)
  return t * t * (3 - 2 * t)
}

export class OrbitControl {
  private yaw = 0
  private lift = 0
  /** Скорость вращения по инерции, рад/с. */
  private spin = 0
  private dragging = false
  /** Секунды с последнего касания. Пока не трогали — облёт в полную силу. */
  private idle = Number.POSITIVE_INFINITY
  /** Время последнего движения при перетаскивании, с — для оценки скорости. */
  private lastMoveAt: number | null = null

  get view(): OrbitView {
    const autoWeight = this.dragging
      ? 0
      : smoothstep((this.idle - CONTROLS.resumeDelay) / CONTROLS.resumeDuration)
    return { yaw: this.yaw, lift: this.lift, autoWeight }
  }

  /** Камера сейчас движется по воле пользователя — сцене нужно рисовать кадры. */
  get isMoving(): boolean {
    return this.dragging || Math.abs(this.spin) > CONTROLS.minSpin
  }

  /**
   * Начало перетаскивания.
   *
   * @param auto  где сейчас камера из-за собственного облёта. Облёт на время
   *   перетаскивания выключается, и если просто обнулить его вклад, камера
   *   прыгнет на треть радиана. Поэтому текущий вклад облёта переносится в
   *   поворот пользователя: картинка под пальцем не дёргается.
   */
  beginDrag(auto: AutoOffset): void {
    this.yaw += auto.yaw * this.view.autoWeight
    this.dragging = true
    this.spin = 0
    this.idle = 0
    this.lastMoveAt = null
  }

  /**
   * Сдвиг пальца или мыши.
   *
   * @param dx, dy   сдвиг в пикселях
   * @param width, height  размер баннера: поворот задан на всю ширину, а не
   *   на пиксель, — так жест ощущается одинаково на телефоне и на мониторе
   * @param at       время события, с
   */
  drag(dx: number, dy: number, width: number, height: number, at: number): void {
    if (!this.dragging || width <= 0 || height <= 0) return

    // Тянем вправо — стадион поворачивается вправо, как предмет под рукой.
    const deltaYaw = (-dx / width) * CONTROLS.yawPerWidth
    this.yaw += deltaYaw
    // Тянем вниз — смотрим сверху: камера поднимается.
    this.lift = clamp(
      this.lift + (dy / height) * CONTROLS.liftPerHeight,
      CONTROLS.minLift,
      CONTROLS.maxLift,
    )

    // Скорость — по последнему движению: её и подхватит инерция.
    if (this.lastMoveAt !== null && at > this.lastMoveAt) {
      this.spin = clamp(deltaYaw / (at - this.lastMoveAt), -CONTROLS.maxSpin, CONTROLS.maxSpin)
    }
    this.lastMoveAt = at
  }

  /**
   * Конец перетаскивания.
   *
   * @param inertia  докрутить по инерции. Выключается при «уменьшить
   *   движение»: камера останавливается там, где её отпустили.
   * @param at       время события, с. Если палец перед отпусканием
   *   остановился, инерции нет — иначе стадион «уезжает» сам.
   */
  endDrag(inertia: boolean, at: number): void {
    if (!this.dragging) return
    this.dragging = false
    const paused = this.lastMoveAt === null || at - this.lastMoveAt > 0.1
    if (!inertia || paused) this.spin = 0
    this.lastMoveAt = null
  }

  /** Шаг времени: инерция затухает, копится время с последнего касания. */
  step(dt: number): void {
    if (this.dragging || dt <= 0) return
    this.idle += dt

    if (this.spin === 0) return
    this.yaw += this.spin * dt
    this.spin *= Math.exp(-CONTROLS.inertiaDamping * dt)
    if (Math.abs(this.spin) <= CONTROLS.minSpin) this.spin = 0
  }
}
