import { useEffect } from 'react'
import { App, Button, DatePicker, Form, Input, InputNumber, Select, Typography } from 'antd'
import dayjs from 'dayjs'
import type { Dayjs } from 'dayjs'
import { useTranslation } from 'react-i18next'
import type { CreateEventInput, UpdateEventInput } from '@tennis/shared'
import { EVENT_FORMATS, PLAYER_LEVELS, createEventSchema, updateEventSchema } from '@tennis/shared'
import { useFormFieldErrors } from '@/hooks/useFormFieldErrors'
import { useIssueText } from '@/hooks/useIssueText'
import type { EventFormValues } from '@/utils/eventForm'
import { changedFields, eventFormField, toEventInput } from '@/utils/eventForm'
import type { FormIssue } from '@/utils/formErrors'
import { issuesToFields } from '@/utils/formErrors'

/** Значения формы так, как их держит antd: дата — объектом календаря, а не строкой. */
type FormState = Omit<EventFormValues, 'startsAt'> & { startsAt: Dayjs | null }

export type EventSubmission =
  { kind: 'create'; input: CreateEventInput } | { kind: 'update'; input: UpdateEventInput }

interface EventFormProps {
  /** С чего начинается форма; при правке — с ним же сравниваются изменения. */
  initial: EventFormValues
  mode: 'create' | 'edit'
  disabled: boolean
  saving: boolean
  /**
   * Отправка. Возвращает ошибки полей от сервера (пусто — сохранено). Имена
   * полей — как в API (`venue.name`), форма сама переведёт их в свои.
   */
  onSubmit: (submission: EventSubmission) => Promise<Record<string, string>>
}

const toFormState = (values: EventFormValues): FormState => ({
  ...values,
  startsAt: values.startsAt ? dayjs(values.startsAt) : null,
})

const fromFormState = (state: FormState): EventFormValues => ({
  ...state,
  startsAt: state.startsAt ? state.startsAt.toISOString() : null,
})

/** Ошибки схемы — на поля формы: путь API (`venue.name`) → имя поля (`venueName`). */
const toFormIssues = (issues: ReadonlyArray<FormIssue>): FormIssue[] =>
  issues.map((issue) => ({ ...issue, path: [eventFormField(issue.path)] }))

/**
 * Форма события: создание и правка.
 *
 * Проверяет ту же zod-схему, что и сервер, — ошибки видны до отправки.
 * При правке уходят только изменённые поля (почему — см. `changedFields`).
 */
export const EventForm = ({ initial, mode, disabled, saving, onSubmit }: EventFormProps) => {
  const { t } = useTranslation()
  const { message } = App.useApp()
  const [form] = Form.useForm<FormState>()
  const fieldErrors = useFormFieldErrors(form)
  const issueMessage = useIssueText()

  // Форма с antd помнит введённое сама; снаружи меняется только `initial` после
  // сохранения — тогда значения уже совпадают с введёнными, сбрасывать нечего.
  useEffect(() => {
    if (disabled) form.setFieldsValue(toFormState(initial))
  }, [disabled, form, initial])

  const showServerErrors = (fields: Record<string, string>) => {
    const mapped: Record<string, string> = {}
    for (const [key, text] of Object.entries(fields)) mapped[eventFormField(key.split('.'))] = text
    fieldErrors.show(mapped)
  }

  const submit = async (intent: 'draft' | 'publish' | 'save') => {
    const values = fromFormState(form.getFieldsValue(true) as FormState)
    const draft = toEventInput(values)

    if (mode === 'create') {
      const parsed = createEventSchema.safeParse({
        ...draft,
        status: intent === 'publish' ? 'published' : 'draft',
      })
      if (!parsed.success) {
        fieldErrors.show(issuesToFields(toFormIssues(parsed.error.issues), issueMessage))
        return
      }
      showServerErrors(await onSubmit({ kind: 'create', input: parsed.data }))
      return
    }

    const changes = changedFields(toEventInput(initial), draft)
    if (Object.keys(changes).length === 0) {
      void message.info(t('organizer.nothingChanged'))
      return
    }
    const parsed = updateEventSchema.safeParse(changes)
    if (!parsed.success) {
      fieldErrors.show(issuesToFields(toFormIssues(parsed.error.issues), issueMessage))
      return
    }
    showServerErrors(await onSubmit({ kind: 'update', input: parsed.data }))
  }

  return (
    <Form<FormState>
      form={form}
      layout="vertical"
      disabled={disabled}
      initialValues={toFormState(initial)}
      onValuesChange={(changed) => fieldErrors.clearChanged(changed)}
      requiredMark={false}
      className="flex flex-col"
    >
      <Typography.Title level={5}>{t('organizer.sectionMain')}</Typography.Title>
      <Form.Item name="title" label={t('organizer.fieldTitle')}>
        <Input maxLength={120} />
      </Form.Item>
      <Form.Item
        name="description"
        label={t('organizer.fieldDescription')}
        extra={t('organizer.fieldDescriptionHint')}
      >
        <Input.TextArea autoSize={{ minRows: 4, maxRows: 12 }} maxLength={4000} />
      </Form.Item>
      <div className="grid gap-x-4 sm:grid-cols-2">
        <Form.Item name="startsAt" label={t('organizer.fieldStartsAt')}>
          <DatePicker
            showTime={{ format: 'HH:mm', minuteStep: 5 }}
            format="DD.MM.YYYY HH:mm"
            // Прошедшие дни выбрать нельзя; прошедший час сегодня поймает схема.
            disabledDate={(day) => day.isBefore(dayjs().startOf('day'))}
            className="w-full"
          />
        </Form.Item>
        <Form.Item name="durationMinutes" label={t('organizer.fieldDuration')}>
          <InputNumber min={0} step={30} className="!w-full" />
        </Form.Item>
      </div>

      <Typography.Title level={5}>{t('organizer.sectionVenue')}</Typography.Title>
      <Form.Item name="venueName" label={t('organizer.fieldVenueName')}>
        <Input maxLength={120} />
      </Form.Item>
      <Form.Item name="venueAddress" label={t('organizer.fieldVenueAddress')}>
        <Input maxLength={240} />
      </Form.Item>
      <div className="grid gap-x-4 sm:grid-cols-2">
        <Form.Item name="lat" label={t('organizer.fieldLat')}>
          <InputNumber step={0.0001} className="!w-full" />
        </Form.Item>
        <Form.Item name="lng" label={t('organizer.fieldLng')}>
          <InputNumber step={0.0001} className="!w-full" />
        </Form.Item>
      </div>
      <Typography.Paragraph type="secondary" className="-mt-2 text-sm">
        {t('organizer.coordinatesHint')}
      </Typography.Paragraph>

      <Typography.Title level={5}>{t('organizer.sectionTerms')}</Typography.Title>
      <div className="grid gap-x-4 sm:grid-cols-2">
        <Form.Item
          name="priceRubles"
          label={t('organizer.fieldPrice')}
          extra={t('organizer.fieldPriceHint')}
        >
          <InputNumber min={0} step={100} className="!w-full" />
        </Form.Item>
        <Form.Item name="maxPlayers" label={t('organizer.fieldMaxPlayers')}>
          <InputNumber min={0} className="!w-full" />
        </Form.Item>
        <Form.Item name="level" label={t('organizer.fieldLevel')}>
          <Select
            options={PLAYER_LEVELS.map((level) => ({ value: level, label: t(`levels.${level}`) }))}
          />
        </Form.Item>
        <Form.Item name="format" label={t('organizer.fieldFormat')}>
          <Select
            options={EVENT_FORMATS.map((format) => ({
              value: format,
              label: t(`formats.${format}`),
            }))}
          />
        </Form.Item>
      </div>

      {disabled ? null : (
        <div className="flex flex-wrap gap-3">
          {mode === 'create' ? (
            <>
              <Button type="primary" loading={saving} onClick={() => void submit('publish')}>
                {t('organizer.publishNow')}
              </Button>
              <Button loading={saving} onClick={() => void submit('draft')}>
                {t('organizer.saveDraft')}
              </Button>
            </>
          ) : (
            <Button type="primary" loading={saving} onClick={() => void submit('save')}>
              {t('organizer.save')}
            </Button>
          )}
        </div>
      )}
    </Form>
  )
}
