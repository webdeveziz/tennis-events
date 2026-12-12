import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import type { FormIssue } from '@/utils/formErrors'
import { issueText } from '@/utils/formErrors'

/**
 * Текст ошибки поля на языке интерфейса. Передаётся в `issuesToFields`:
 * знакомую ошибку переводит по словарю `validation.*`, незнакомую оставляет
 * как есть (undefined → исходное сообщение схемы).
 */
export const useIssueText = () => {
  const { t } = useTranslation()

  return useCallback(
    (issue: FormIssue): string | undefined => {
      const text = issueText(issue)
      // Ключ собран из данных, поэтому типизированный t его не узнаёт.
      return text ? t(text.key as never, text.values) : undefined
    },
    [t],
  )
}
