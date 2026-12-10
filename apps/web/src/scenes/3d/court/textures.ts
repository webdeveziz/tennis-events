import { COLORS, COURT } from './courtConfig'

/**
 * Процедурные текстуры: картинки, нарисованные кодом на обычном canvas.
 *
 * Сцене нужны простые, повторяющиеся узоры — зерно покрытия, ячейки
 * сетки, шов мяча, надпись на бортах. Рисовать их на лету дешевле, чем
 * тянуть файлы по сети, и все они масштабируются без потери качества.
 *
 * Функции возвращают canvas; в текстуру Three.js его превращает тот, кто
 * зовёт, — и он же отвечает за её освобождение.
 */

const createCanvas = (width: number, height: number) => {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('2D-контекст canvas недоступен')
  return { canvas, ctx }
}

/**
 * Детерминированный генератор случайных чисел (mulberry32). Обычный
 * Math.random давал бы каждый раз другую картинку — а стадион должен
 * выглядеть одинаково при каждом заходе.
 */
export const seededRandom = (seed: number) => {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Зерно хард-покрытия: светлый фон с мелкими крапинками. Используется как
 * карта цвета (умножается на цвет материала) — сам цвет задаёт материал.
 */
export const drawGrain = (size = 256): HTMLCanvasElement => {
  const { canvas, ctx } = createCanvas(size, size)
  const random = seededRandom(7)

  ctx.fillStyle = '#ededed'
  ctx.fillRect(0, 0, size, size)

  for (let i = 0; i < size * size * 0.35; i += 1) {
    const shade = 200 + Math.floor(random() * 55)
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`
    ctx.fillRect(Math.floor(random() * size), Math.floor(random() * size), 1, 1)
  }

  return canvas
}

/** Поля вокруг корта на текстуре разметки, м: задние линии лежат на самом краю корта. */
export const COURT_TEXTURE_MARGIN = 0.5

/**
 * Корт целиком в одной картинке: покрытие, разметка, зерно.
 *
 * Почему разметка нарисована, а не сделана отдельными полосками-мешами.
 * Линия шириной 7 см с трибуны занимает меньше пикселя, и геометрия
 * такой толщины рвётся сглаживанием в пунктир. Текстура же уменьшается
 * через mip-уровни — заранее посчитанные уменьшенные копии, — и тонкая
 * линия издалека становится просто бледнее, но остаётся цельной.
 */
export const drawCourtSurface = (pixelsPerMeter = 64): HTMLCanvasElement => {
  const margin = COURT_TEXTURE_MARGIN
  const widthM = COURT.length + margin * 2
  const heightM = COURT.doublesWidth + margin * 2
  const { canvas, ctx } = createCanvas(
    Math.round(widthM * pixelsPerMeter),
    Math.round(heightM * pixelsPerMeter),
  )
  // Метры корта (центр — у сетки) → пиксели холста.
  const px = (meters: number) => meters * pixelsPerMeter
  const toX = (x: number) => px(x + widthM / 2)
  const toY = (z: number) => px(z + heightM / 2)

  ctx.fillStyle = COLORS.runoff
  ctx.fillRect(0, 0, canvas.width, canvas.height)

  ctx.fillStyle = COLORS.court
  ctx.fillRect(
    toX(-COURT.length / 2),
    toY(-COURT.doublesWidth / 2),
    px(COURT.length),
    px(COURT.doublesWidth),
  )

  const halfLength = COURT.length / 2
  const halfDoubles = COURT.doublesWidth / 2
  const halfSingles = COURT.singlesWidth / 2
  const service = COURT.serviceLineDistance
  const w = COURT.lineWidth

  /** [длина по X, ширина по Z, центр X, центр Z] */
  const lines: Array<[number, number, number, number]> = [
    // Задние линии
    [w, COURT.doublesWidth + w, -halfLength, 0],
    [w, COURT.doublesWidth + w, halfLength, 0],
    // Боковые: парные и одиночные
    [COURT.length, w, 0, -halfDoubles],
    [COURT.length, w, 0, halfDoubles],
    [COURT.length, w, 0, -halfSingles],
    [COURT.length, w, 0, halfSingles],
    // Линии подачи и центральная линия между ними
    [w, COURT.singlesWidth, -service, 0],
    [w, COURT.singlesWidth, service, 0],
    [service * 2, w, 0, 0],
    // Центральные метки на задних линиях
    [0.2, w, -halfLength + 0.1, 0],
    [0.2, w, halfLength - 0.1, 0],
  ]

  ctx.fillStyle = COLORS.lines
  for (const [sizeX, sizeZ, x, z] of lines) {
    ctx.fillRect(toX(x - sizeX / 2), toY(z - sizeZ / 2), px(sizeX), px(sizeZ))
  }

  // Зерно — попиксельно через ImageData: в сотни раз быстрее, чем
  // рисовать сотни тысяч точек по одной.
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const random = seededRandom(3)
  for (let i = 0; i < image.data.length; i += 4) {
    const shade = 0.9 + random() * 0.1
    image.data[i] = image.data[i]! * shade
    image.data[i + 1] = image.data[i + 1]! * shade
    image.data[i + 2] = image.data[i + 2]! * shade
  }
  ctx.putImageData(image, 0, 0)

  return canvas
}

/**
 * Ячейки сетки — только альфа: белые нити на чёрном. Цвет нитей задаёт
 * материал, а прозрачность между ними — эта карта.
 */
export const drawNetMesh = (size = 64): HTMLCanvasElement => {
  const { canvas, ctx } = createCanvas(size, size)
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, size, size)
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = size * 0.09
  ctx.strokeRect(0, 0, size, size)
  return canvas
}

/** Шов мяча на развёртке сферы — синусоида с двумя периодами. */
export const drawBallSeam = (): HTMLCanvasElement => {
  const { canvas, ctx } = createCanvas(256, 128)

  ctx.fillStyle = COLORS.ball
  ctx.fillRect(0, 0, 256, 128)

  ctx.strokeStyle = COLORS.ballSeam
  ctx.lineWidth = 7
  ctx.beginPath()
  for (let x = 0; x <= 256; x += 2) {
    const y = 64 + Math.sin((x / 256) * Math.PI * 4) * 30
    if (x === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()

  return canvas
}

/** Рекламный LED-борт: тёмный фон, надпись и полоса акцентного цвета. */
export const drawBoard = (text: string): HTMLCanvasElement => {
  const { canvas, ctx } = createCanvas(1024, 64)

  ctx.fillStyle = COLORS.board
  ctx.fillRect(0, 0, 1024, 64)

  ctx.fillStyle = COLORS.boardAccent
  ctx.fillRect(0, 56, 1024, 8)

  ctx.fillStyle = COLORS.boardText
  ctx.font = 'bold 38px system-ui, sans-serif'
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.fillText(text, 256, 30)
  ctx.fillText(text, 768, 30)

  return canvas
}

/** Панель прожектора: сетка ярких ламп на тёмной раме. */
export const drawFloodPanel = (): HTMLCanvasElement => {
  const { canvas, ctx } = createCanvas(128, 64)
  ctx.fillStyle = '#1a1d21'
  ctx.fillRect(0, 0, 128, 64)

  ctx.fillStyle = '#ffffff'
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      ctx.beginPath()
      ctx.arc(10 + col * 15.4, 9 + row * 15.4, 5.5, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  return canvas
}

/** Мягкая круглая точка — для пылинок и шлейфа. */
export const drawSoftDot = (size = 64): HTMLCanvasElement => {
  const { canvas, ctx } = createCanvas(size, size)
  const half = size / 2
  const gradient = ctx.createRadialGradient(half, half, 0, half, half, half)
  gradient.addColorStop(0, 'rgba(255,255,255,1)')
  gradient.addColorStop(0.4, 'rgba(255,255,255,0.5)')
  gradient.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, size, size)
  return canvas
}
