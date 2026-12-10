/**
 * Форматирование для показа. Чистые функции: язык приходит аргументом.
 */

/**
 * Копейки → «1 236 ₽» или «1 236,50 ₽».
 *
 * Деление на 100 здесь допустимо: это показ, а не расчёт. Дробная часть
 * печатается, только если она есть, — «1 200,00 ₽» в карточке выглядит шумно.
 */
export const formatMoney = (kopecks: number, locale: string): string => {
  const hasKopecks = kopecks % 100 !== 0

  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'RUB',
    minimumFractionDigits: hasKopecks ? 2 : 0,
    maximumFractionDigits: hasKopecks ? 2 : 0,
  }).format(kopecks / 100)
}

/** ISO-строка из API → «12 дек., 19:00» в часовом поясе браузера. */
export const formatDateTime = (iso: string, locale: string, timeZone?: string): string =>
  new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    ...(timeZone ? { timeZone } : {}),
  }).format(new Date(iso))
