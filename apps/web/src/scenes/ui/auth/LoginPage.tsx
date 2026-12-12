import { useEffect } from 'react'
import { Alert, Button, Card, Form, Input, Typography } from 'antd'
import { observer } from 'mobx-react-lite'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import type { LoginInput } from '@tennis/shared'
import { loginSchema } from '@tennis/shared'
import { useErrorText } from '@/hooks/useErrorText'
import { useFormFieldErrors } from '@/hooks/useFormFieldErrors'
import { useIssueText } from '@/hooks/useIssueText'
import { useStore } from '@/hooks/useStore'
import { issuesToFields } from '@/utils/formErrors'
import { useReturnPath } from './useReturnPath'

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
  const location = useLocation()
  const [form] = Form.useForm<LoginInput>()
  const fieldErrors = useFormFieldErrors(form)
  const issueMessage = useIssueText()

  // Ошибка прошлой попытки не должна встречать пользователя при следующем заходе.
  useEffect(() => () => auth.resetLoginError(), [auth])

  if (auth.isAuthenticated) return <Navigate to={returnPath} replace />

  const submit = async (values: LoginInput) => {
    const parsed = loginSchema.safeParse(values)
    if (!parsed.success) {
      fieldErrors.show(issuesToFields(parsed.error.issues, issueMessage))
      return
    }

    const ok = await auth.login(parsed.data)
    if (ok) {
      void navigate(returnPath, { replace: true })
    } else if (auth.loginError?.code === 'validation_error') {
      fieldErrors.show(auth.loginError.fields)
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
          onValuesChange={fieldErrors.clearChanged}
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

        {/* Адрес возврата передаётся дальше: зарегистрировавшись, человек вернётся туда же. */}
        <Typography.Paragraph className="!mt-4 !mb-0 text-center">
          {t('auth.noAccount')}{' '}
          <Link to="/register" state={location.state}>
            {t('auth.toRegister')}
          </Link>
        </Typography.Paragraph>
      </Card>
    </div>
  )
})
