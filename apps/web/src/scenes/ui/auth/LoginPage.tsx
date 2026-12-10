import { useEffect } from 'react'
import { Alert, Button, Card, Form, Input, Typography } from 'antd'
import { observer } from 'mobx-react-lite'
import { useTranslation } from 'react-i18next'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import type { LoginInput } from '@tennis/shared'
import { loginSchema } from '@tennis/shared'
import { useErrorText } from '@/hooks/useErrorText'
import { useStore } from '@/hooks/useStore'
import { issuesToFields } from '@/utils/formErrors'

/** Куда вернуть пользователя после входа: туда, откуда его отправили на вход. */
const useReturnPath = (): string => {
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from
  return from?.startsWith('/') ? from : '/'
}

/**
 * Вход.
 *
 * Форма проверяется той же zod-схемой, что и на сервере (`loginSchema` из
 * shared): ошибку в адресе почты пользователь видит сразу, без похода в сеть.
 */
export const LoginPage = observer(() => {
  const { auth } = useStore()
  const { t } = useTranslation()
  const errorText = useErrorText()
  const navigate = useNavigate()
  const returnPath = useReturnPath()
  const [form] = Form.useForm<LoginInput>()

  // Ошибка прошлой попытки не должна встречать пользователя при следующем заходе.
  useEffect(() => () => auth.resetLoginError(), [auth])

  if (auth.isAuthenticated) return <Navigate to={returnPath} replace />

  const showFieldErrors = (fields: Record<string, string>) => {
    form.setFields(
      Object.entries(fields).map(([name, message]) => ({
        name: name as keyof LoginInput,
        errors: [message],
      })),
    )
  }

  const submit = async (values: LoginInput) => {
    const parsed = loginSchema.safeParse(values)
    if (!parsed.success) {
      showFieldErrors(issuesToFields(parsed.error.issues))
      return
    }

    const ok = await auth.login(parsed.data)
    if (ok) {
      void navigate(returnPath, { replace: true })
    } else if (auth.loginError?.code === 'validation_error') {
      showFieldErrors(auth.loginError.fields)
    }
  }

  const error = auth.loginError
  const alertText =
    error && error.code !== 'validation_error'
      ? error.code === 'unauthorized'
        ? t('auth.invalidCredentials')
        : errorText(error)
      : null

  return (
    <div className="mx-auto w-full max-w-sm">
      <Card>
        <Typography.Title level={3}>{t('auth.title')}</Typography.Title>

        {alertText ? <Alert className="!mb-4" type="error" showIcon title={alertText} /> : null}

        {/* Пустые строки по умолчанию: нетронутое поле antd отдаёт как undefined,
            и схема ответила бы общим «expected string» вместо «Введите пароль». */}
        <Form
          form={form}
          layout="vertical"
          requiredMark={false}
          initialValues={{ email: '', password: '' }}
          onFinish={submit}
        >
          {/* inputMode, а не type="email": встроенная проверка браузера заблокировала
              бы отправку раньше нашей схемы и показала бы своё сообщение на языке ОС. */}
          <Form.Item name="email" label={t('auth.email')}>
            <Input inputMode="email" autoComplete="email" autoFocus />
          </Form.Item>
          <Form.Item name="password" label={t('auth.password')}>
            <Input.Password autoComplete="current-password" />
          </Form.Item>
          <Button type="primary" htmlType="submit" block loading={auth.loginPending}>
            {t('auth.submit')}
          </Button>
        </Form>
      </Card>
    </div>
  )
})
