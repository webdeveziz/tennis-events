import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import type { ApiRequestError } from '@/services'
import { ru } from '@/i18n/locales/ru'

type ErrorKey = keyof typeof ru.errors

/** Ключи одинаковы во всех словарях — проверяем по основному. */
const isKnownCode = (code: string): code is ErrorKey => code in ru.errors

/**
 * Ошибка API → текст для человека на текущем языке.
 *
 * Перевод ищется по машинному `code`. Если такого кода в словаре нет,
 * показывается сообщение сервера — оно тоже человеческое, хоть и пока
 * всегда по-русски.
 */
export const useErrorText = () => {
  const { t } = useTranslation()

  return useCallback(
    (error: ApiRequestError): string => {
      if (isKnownCode(error.code)) return t(`errors.${error.code}`)
      return error.message || t('errors.default')
    },
    [t],
  )
}
