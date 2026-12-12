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
