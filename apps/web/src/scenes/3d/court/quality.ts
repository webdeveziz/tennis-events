import type { QUALITY } from './courtConfig'

export type QualityLevel = keyof typeof QUALITY
export type QualitySettings = (typeof QUALITY)[QualityLevel]

/**
 * Выбрать качество по признакам устройства. Чистая функция: признаки
 * передаются снаружи, поэтому решение проверяется тестом без браузера.
 *
 * Телефон (узкий экран) или слабый процессор — облегчённый режим: свечение
 * и большие тени там съедят батарею быстрее, чем пользователь долистает
 * каталог.
 */
export const pickQuality = (device: {
  viewportWidth: number
  hardwareConcurrency: number | undefined
}): QualityLevel => {
  if (device.viewportWidth < 768) return 'medium'
  if (device.hardwareConcurrency !== undefined && device.hardwareConcurrency <= 4) return 'medium'
  return 'high'
}
