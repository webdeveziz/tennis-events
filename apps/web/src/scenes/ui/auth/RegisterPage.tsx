import { useEffect } from 'react'
import { Alert, Button, Card, Form, Input, Radio, Typography } from 'antd'
import { observer } from 'mobx-react-lite'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import type { RegisterInput } from '@tennis/shared'
import { PLAYER_LEVELS, registerSchema } from '@tennis/shared'
import { useErrorText } from '@/hooks/useErrorText'
import { useFormFieldErrors } from '@/hooks/useFormFieldErrors'
import { useIssueText } from '@/hooks/useIssueText'
import { useStore } from '@/hooks/useStore'
import { issuesToFields } from '@/utils/formErrors'
import { useReturnPath } from './useReturnPath'

/**
 * Регистрация.
 *
 * Как и вход, форма проверяется той же zod-схемой, что и на сервере
 * (`registerSchema` из shared): слабый пароль или опечатку в почте
 * пользователь видит сразу, без похода в сеть. После регистрации сервер
 * сразу открывает сессию — человек возвращается туда, откуда пришёл, уже
 * вошедшим (например, на событие, куда хотел записаться).
 */
export const RegisterPage = observer(() => {
  const { auth } = useStore()
  const { t } = useTranslation()
  const errorText = useErrorText()
  const navigate = useNavigate()
  const location = useLocation()
  const returnPath = useReturnPath()
  const [form] = Form.useForm<RegisterInput>()
  const fieldErrors = useFormFieldErrors(form)
  const issueMessage = useIssueText()

  useEffect(() => () => auth.resetRegisterError(), [auth])

  if (auth.isAuthenticated) return <Navigate to={returnPath} replace />

  const submit = async (values: RegisterInput) => {
    const parsed = registerSchema.safeParse(values)
    if (!parsed.success) {
      fieldErrors.show(issuesToFields(parsed.error.issues, issueMessage))
      return
    }

    const ok = await auth.register(parsed.data)
    if (ok) {
      void navigate(returnPath, { replace: true })
      return
    }
    // Сервер называет поля и при ошибке проверки, и при занятой почте (409).
    const error = auth.registerError
    if (!error) return
    // Занятая почта — единственная ошибка поля, которую ловит только сервер: текст
    // берём свой, на языке интерфейса. Прочие ошибки сервера сюда доходят, только
    // если разошлись схемы, — их показываем как есть.
    fieldErrors.show(
      error.code === 'conflict' ? { email: t('validation.emailTaken') } : error.fields,
    )
  }

  const error = auth.registerError
  const alertText =
    error && error.code !== 'validation_error'
      ? error.code === 'conflict'
        ? t('auth.emailTaken')
        : errorText(error)
      : null

  return (
    <div className="mx-auto w-full max-w-sm">
      <Card>
        <Typography.Title level={3}>{t('auth.registerTitle')}</Typography.Title>

        {alertText ? <Alert className="!mb-4" type="error" showIcon title={alertText} /> : null}

        {/* Пустые строки по умолчанию — как на входе: иначе нетронутое поле
            пришло бы как undefined, и схема ответила бы общим «expected string». */}
        <Form
          form={form}
          layout="vertical"
          requiredMark={false}
          initialValues={{ email: '', displayName: '', password: '', level: 'beginner' }}
          onValuesChange={fieldErrors.clearChanged}
          onFinish={submit}
        >
          {/* inputMode, а не type="email": иначе браузер проверит адрес раньше
              нашей схемы и покажет своё сообщение на языке ОС. */}
          <Form.Item name="email" label={t('auth.email')}>
            <Input inputMode="email" autoComplete="email" autoFocus />
          </Form.Item>
          <Form.Item
            name="displayName"
            label={t('auth.displayName')}
            extra={t('auth.displayNameHint')}
          >
            <Input autoComplete="name" />
          </Form.Item>
          <Form.Item name="level" label={t('auth.level')}>
            <Radio.Group
              vertical
              options={PLAYER_LEVELS.map((level) => ({
                value: level,
                label: t(`playerLevels.${level}`),
              }))}
            />
          </Form.Item>
          {/* new-password: менеджер паролей предложит сгенерировать надёжный. */}
          <Form.Item name="password" label={t('auth.password')} extra={t('auth.passwordHint')}>
            <Input.Password autoComplete="new-password" />
          </Form.Item>
          <Button type="primary" htmlType="submit" block loading={auth.registerPending}>
            {t('auth.registerSubmit')}
          </Button>
        </Form>

        <Typography.Paragraph className="!mt-4 !mb-0 text-center">
          {t('auth.haveAccount')}{' '}
          <Link to="/login" state={location.state}>
            {t('auth.toLogin')}
          </Link>
        </Typography.Paragraph>
      </Card>
    </div>
  )
})
