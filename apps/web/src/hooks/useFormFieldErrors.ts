import { useCallback } from 'react'
import type { FormInstance } from 'antd'

/**
 * Ошибки по полям формы, которые ставим сами — от zod-схемы или от сервера.
 *
 * antd сам снимает только ошибки своих правил (`rules`), а у наших форм
 * правил нет: проверяет общая схема из shared. Ошибку, поставленную через
 * `setFields`, antd держит, пока её не уберут явно, — и человек, уже
 * исправивший имя, продолжал бы видеть «Имя не короче 2 символов». Поэтому:
 *  - `show` перед новыми ошибками убирает все старые;
 *  - `clearChanged` (в `onValuesChange`) убирает ошибку с поля, которое правят.
 */
export const useFormFieldErrors = <Values extends object>(form: FormInstance<Values>) => {
  const show = useCallback(
    (fields: Record<string, string>) => {
      // Типы antd выводят допустимые пути из Values; здесь поля приходят строками
      // (от сервера), поэтому путь приводится — проверка имени на совести схемы.
      const cleared = form.getFieldsError().map(({ name }) => ({ name: name as never, errors: [] }))
      const failed = Object.entries(fields).map(([name, message]) => ({
        name: name as never,
        errors: [message],
      }))
      form.setFields([...cleared, ...failed])
    },
    [form],
  )

  const clearChanged = useCallback(
    (changed: Partial<Values>) => {
      form.setFields(Object.keys(changed).map((name) => ({ name: name as never, errors: [] })))
    },
    [form],
  )

  return { show, clearChanged }
}
