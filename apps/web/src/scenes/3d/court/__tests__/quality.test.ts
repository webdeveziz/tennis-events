import { describe, expect, it } from 'vitest'
import { pickQuality } from '../quality'

describe('pickQuality', () => {
  it('десктоп с мощным процессором — высокое качество', () => {
    expect(pickQuality({ viewportWidth: 1440, hardwareConcurrency: 8 })).toBe('high')
  })

  it('телефон — облегчённое, сколько бы ядер ни было', () => {
    expect(pickQuality({ viewportWidth: 390, hardwareConcurrency: 8 })).toBe('medium')
  })

  it('слабый процессор — облегчённое', () => {
    expect(pickQuality({ viewportWidth: 1440, hardwareConcurrency: 4 })).toBe('medium')
  })

  it('браузер не сообщил число ядер — решаем по ширине', () => {
    expect(pickQuality({ viewportWidth: 1440, hardwareConcurrency: undefined })).toBe('high')
  })
})
