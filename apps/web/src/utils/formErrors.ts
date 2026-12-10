/**
 * Ошибки форм. Чистые функции.
 */

/**
 * Ошибки валидации (zod или сервера) → поля формы.
 *
 * Тип описан структурно, без импорта zod: функции всё равно, откуда
 * пришла ошибка, лишь бы у неё был путь и сообщение. Первое сообщение на
 * поле выигрывает — показывать три ошибки под одним инпутом незачем.
 */
export const issuesToFields = (
  issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey>; message: string }>,
): Record<string, string> => {
  const fields: Record<string, string> = {}

  for (const issue of issues) {
    const key = issue.path.map(String).join('.') || '_'
    fields[key] ??= issue.message
  }

  return fields
}
