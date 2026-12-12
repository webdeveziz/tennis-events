import { Alert, Button } from 'antd'
import { observer } from 'mobx-react-lite'
import { useTranslation } from 'react-i18next'
import { useErrorText } from '@/hooks/useErrorText'
import { useStore } from '@/hooks/useStore'

/**
 * Напоминание под шапкой: почта не подтверждена. Сайтом при этом можно
 * пользоваться полностью — плашка только просит открыть письмо и даёт
 * отправить его ещё раз.
 */
export const EmailVerificationBanner = observer(() => {
  const { auth } = useStore()
  const { t } = useTranslation()
  const errorText = useErrorText()

  if (!auth.needsEmailVerification || !auth.user) return null

  const error = auth.resendError
  // Чаще раза в минуту сервер письмо не шлёт — это не сбой, объясняем по-человечески.
  const errorMessage = error
    ? error.code === 'too_many_requests'
      ? t('verify.tooSoon')
      : errorText(error)
    : null

  return (
    <Alert
      banner
      type={error ? 'warning' : 'info'}
      title={
        errorMessage ??
        (auth.resendSent ? t('verify.sent') : t('verify.banner', { email: auth.user.email }))
      }
      action={
        <Button
          size="small"
          loading={auth.resendPending}
          onClick={() => void auth.resendVerificationEmail()}
        >
          {t('verify.resend')}
        </Button>
      }
    />
  )
})
