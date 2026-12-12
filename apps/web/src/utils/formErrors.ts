/**
 * Ошибки форм. Чистые функции.
 */

/**
 * Ошибка проверки в том виде, в каком её отдаёт zod. Тип описан структурно,
 * без импорта zod: функциям всё равно, откуда пришла ошибка, лишь бы у неё
 * был путь, код и сообщение.
 */
export interface FormIssue {
  path: ReadonlyArray<PropertyKey>
  message: string
  code?: string
  minimum?: number | bigint
  maximum?: number | bigint
  format?: string
  pattern?: string
}

/**
 * Поля формы события (см. utils/eventForm.ts), у которых пустое значение —
 * «заполните поле». Уровень и формат сюда не входят: для них есть свои фразы
 * «выберите…».
 */
const EVENT_FIELDS = new Set([
  'title',
  'description',
  'startsAt',
  'durationMinutes',
  'venueName',
  'venueAddress',
  'lat',
  'lng',
  'priceRubles',
  'maxPlayers',
])

/** Ключ словаря `validation.*` и подстановки для него. */
export interface IssueText {
  key: string
  values?: Record<string, string>
}

/**
 * Какую фразу словаря показать для ошибки поля.
 *
 * Сообщения в схемах `@tennis/shared` написаны по-русски — их же сервер
 * отдаёт в API. Интерфейс на английском не может показать их как есть,
 * поэтому ошибка переводится по смыслу: поле + код zod (короче минимума,
 * не тот формат…), а не по тексту. Незнакомая ошибка — null: тогда
 * показывается исходное сообщение схемы.
 */
export const issueText = (issue: FormIssue): IssueText | null => {
  const field = String(issue.path[0] ?? '')
  const min = issue.minimum === undefined ? '' : String(issue.minimum)
  const max = issue.maximum === undefined ? '' : String(issue.maximum)

  /** Длина или число вне пределов: одна пара ключей на поле. */
  const range = (minKey: string, maxKey: string): IssueText | null => {
    if (issue.code === 'too_small') return { key: minKey, values: { min } }
    if (issue.code === 'too_big') return { key: maxKey, values: { max } }
    return null
  }

  // Поле не заполнено вовсе (пустое число, не выбрана дата) — у всех полей формы
  // события одна фраза. Пустая строка сюда не попадает: это too_small, ниже.
  if (issue.code === 'invalid_type' && EVENT_FIELDS.has(field)) {
    return { key: 'validation.required' }
  }

  switch (field) {
    case 'email':
      return { key: 'validation.email' }
    case 'password':
      if (issue.code === 'too_small') {
        // Минимум 1 — это «поле пустое» на входе, а не правило длины пароля.
        return min === '1'
          ? { key: 'validation.passwordRequired' }
          : { key: 'validation.passwordMin', values: { min } }
      }
      if (issue.code === 'too_big') return { key: 'validation.passwordMax', values: { max } }
      if (issue.code === 'invalid_format') {
        return issue.pattern?.includes('\\d')
          ? { key: 'validation.passwordDigit' }
          : { key: 'validation.passwordLetter' }
      }
      return null
    case 'displayName':
      if (issue.code === 'too_small') return { key: 'validation.nameMin', values: { min } }
      if (issue.code === 'too_big') return { key: 'validation.nameMax', values: { max } }
      return null
    case 'level':
      return { key: 'validation.level' }

    // Поля формы события. Имена — формы, а не API: путь ошибки переводит
    // eventFormField (venue.name → venueName, priceKopecks → priceRubles).
    case 'title':
      return range('validation.titleMin', 'validation.titleMax')
    case 'description':
      return range('validation.descriptionMin', 'validation.descriptionMax')
    case 'startsAt':
      // Единственная проверка даты сверх формата — «не в прошлом».
      return { key: 'validation.startsAtPast' }
    case 'durationMinutes':
      return range('validation.durationMin', 'validation.durationMax')
    case 'venueName':
      return range('validation.venueNameMin', 'validation.venueNameMax')
    case 'venueAddress':
      return range('validation.venueAddress', 'validation.venueAddressMax')
    case 'lat':
      return { key: 'validation.lat' }
    case 'lng':
      return { key: 'validation.lng' }
    case 'priceRubles':
      // Предел схемы — в копейках; человеку он показывается готовой фразой в рублях.
      return issue.code === 'too_big'
        ? { key: 'validation.priceMax' }
        : { key: 'validation.priceMin' }
    case 'maxPlayers':
      return range('validation.playersMin', 'validation.playersMax')
    case 'format':
      return { key: 'validation.format' }
    default:
      return null
  }
}

/**
 * Ошибки валидации (zod или сервера) → поля формы.
 *
 * Первое сообщение на поле выигрывает — показывать три ошибки под одним
 * инпутом незачем.
 *
 * @param describe  перевод ошибки в текст на языке интерфейса; если не
 *   передан или вернул undefined — берётся исходное сообщение.
 */
export const issuesToFields = (
  issues: ReadonlyArray<FormIssue>,
  describe?: (issue: FormIssue) => string | undefined,
): Record<string, string> => {
  const fields: Record<string, string> = {}

  for (const issue of issues) {
    const key = issue.path.map(String).join('.') || '_'
    fields[key] ??= describe?.(issue) ?? issue.message
  }

  return fields
}
