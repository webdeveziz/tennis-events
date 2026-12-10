/**
 * Перевод копеек в строку «рубли.копейки» и обратно.
 *
 * Провайдеры принимают сумму строкой вида "1236.00". Получить её делением
 * `kopecks / 100` и `toFixed(2)` нельзя: деление даёт число с плавающей
 * точкой, и на больших суммах округление начинает врать. Поэтому строка
 * собирается и разбирается как текст — целая часть отдельно, копейки отдельно.
 */

export const kopecksToAmount = (kopecks: number): string => {
  if (!Number.isInteger(kopecks) || kopecks < 0) {
    throw new Error(`Ожидается неотрицательное целое число копеек, получено: ${kopecks}`)
  }

  const rubles = Math.trunc(kopecks / 100)
  const rest = kopecks % 100

  return `${rubles}.${String(rest).padStart(2, '0')}`
}

export const amountToKopecks = (amount: string): number => {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(amount.trim())
  if (!match) throw new Error(`Не удалось разобрать сумму: "${amount}"`)

  const rubles = Number(match[1])
  // "5" после точки — это 50 копеек, а не 5: дополняем справа.
  const kopecks = Number((match[2] ?? '0').padEnd(2, '0'))

  return rubles * 100 + kopecks
}
