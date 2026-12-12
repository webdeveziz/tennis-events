import type { AutoOffset, OrbitControl } from './orbitControl'

export interface CourtControlsOptions {
  /** Где сейчас камера из-за собственного облёта — чтобы начать перетаскивание без рывка. */
  autoOffset: () => AutoOffset
  /** Докручивать ли по инерции (нет при «уменьшить движение»). */
  inertia: () => boolean
  /** Положение камеры изменилось — сцене пора нарисовать кадр. */
  onChange: () => void
}

/**
 * Перевод событий мыши и пальца на канвасе в вызовы `OrbitControl`.
 *
 * Здесь только DOM: подписки, захват указателя, размеры. Вся математика —
 * в orbitControl.ts.
 *
 * На телефоне вертикальный жест должен остаться прокруткой страницы, иначе
 * баннер во весь экран превращается в ловушку, из которой не уйти вниз.
 * Поэтому канвасу ставится `touch-action: pan-y`: браузер сам забирает
 * вертикальные жесты под прокрутку (и присылает `pointercancel`), а
 * горизонтальные отдаёт нам. Поднимать камеру пальцем по этой же причине
 * нельзя — только мышью.
 */
export class CourtControls {
  private pointerId: number | null = null
  private lastX = 0
  private lastY = 0
  private isTouch = false

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly control: OrbitControl,
    private readonly options: CourtControlsOptions,
  ) {
    canvas.style.touchAction = 'pan-y'
    canvas.style.cursor = 'grab'
    canvas.addEventListener('pointerdown', this.onPointerDown)
    canvas.addEventListener('pointermove', this.onPointerMove)
    canvas.addEventListener('pointerup', this.onPointerUp)
    canvas.addEventListener('pointercancel', this.onPointerUp)
  }

  dispose(): void {
    this.canvas.removeEventListener('pointerdown', this.onPointerDown)
    this.canvas.removeEventListener('pointermove', this.onPointerMove)
    this.canvas.removeEventListener('pointerup', this.onPointerUp)
    this.canvas.removeEventListener('pointercancel', this.onPointerUp)
  }

  private readonly onPointerDown = (event: PointerEvent): void => {
    // Только левая кнопка и только один палец: второй палец — это уже
    // масштабирование страницы, его не перехватываем.
    if (this.pointerId !== null || event.button !== 0) return

    this.pointerId = event.pointerId
    this.lastX = event.clientX
    this.lastY = event.clientY
    this.isTouch = event.pointerType === 'touch'
    // Захват: перетаскивание продолжается, даже если мышь ушла за край баннера.
    this.canvas.setPointerCapture(event.pointerId)
    this.canvas.style.cursor = 'grabbing'

    this.control.beginDrag(this.options.autoOffset())
    this.options.onChange()
  }

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (event.pointerId !== this.pointerId) return

    const dx = event.clientX - this.lastX
    const dy = this.isTouch ? 0 : event.clientY - this.lastY
    this.lastX = event.clientX
    this.lastY = event.clientY

    const { width, height } = this.canvas.getBoundingClientRect()
    this.control.drag(dx, dy, width, height, event.timeStamp / 1000)
    this.options.onChange()
  }

  private readonly onPointerUp = (event: PointerEvent): void => {
    if (event.pointerId !== this.pointerId) return

    this.pointerId = null
    this.canvas.style.cursor = 'grab'
    if (this.canvas.hasPointerCapture(event.pointerId)) {
      this.canvas.releasePointerCapture(event.pointerId)
    }

    this.control.endDrag(this.options.inertia(), event.timeStamp / 1000)
    this.options.onChange()
  }
}
