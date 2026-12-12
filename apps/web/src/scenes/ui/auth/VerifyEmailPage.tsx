import { useEffect } from 'react'
import { Button, Result, Spin } from 'antd'
import { observer } from 'mobx-react-lite'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useStore } from '@/hooks/useStore'

/**
 * Сюда ведёт ссылка из письма: `/verify-email?token=…`. Страница сама
 * отправляет токен на сервер и показывает итог. Вход не нужен — письмо
 * часто открывают на другом устройстве.
 */
export const VerifyEmailPage = observer(() => {
  const { auth } = useStore()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') ?? ''

  useEffect(() => {
    // В StrictMode эффект срабатывает дважды — это безопасно: повторный
    // переход по сработавшей ссылке сервер тоже считает успехом.
    void auth.verifyEmail(token)
  }, [auth, token])

  const toCatalog = (
    <Button type="primary" onClick={() => void navigate('/')}>
      {t('verify.toCatalog')}
    </Button>
  )

  if (auth.verifyStatus === 'success') {
    return (
      <Result
        status="success"
        title={t('verify.success')}
        subTitle={t('verify.successHint')}
        extra={toCatalog}
      />
    )
  }

  if (auth.verifyStatus === 'error') {
    return (
      <Result
        status="warning"
        title={t('verify.failed')}
        subTitle={auth.isAuthenticated ? t('verify.failedHint') : t('verify.failedHintGuest')}
        extra={
          auth.needsEmailVerification ? (
            <Button
              type="primary"
              loading={auth.resendPending}
              disabled={auth.resendSent}
              onClick={() => void auth.resendVerificationEmail()}
            >
              {auth.resendSent ? t('verify.sent') : t('verify.resend')}
            </Button>
          ) : (
            toCatalog
          )
        }
      />
    )
  }

  return (
    <div className="flex flex-col items-center gap-4 py-16">
      <Spin size="large" />
      {t('verify.checking')}
    </div>
  )
})
