import { useEffect, useMemo } from 'react'
import { Alert, App, Button, Popconfirm, Skeleton, Tooltip, Typography } from 'antd'
import { observer } from 'mobx-react-lite'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ErrorState } from '@/components/ErrorState'
import { useErrorText } from '@/hooks/useErrorText'
import { useStore } from '@/hooks/useStore'
import { EVENT_FORM_FIELDS, emptyEventForm, eventFormField, fromEvent } from '@/utils/eventForm'
import { formatDateTime } from '@/utils/format'
import type { EventSubmission } from './EventForm'
import { EventForm } from './EventForm'
import { EventStatusTag } from './EventStatusTag'
import { ParticipantsPanel } from './ParticipantsPanel'

/**
 * Событие в кабинете организатора. Без `:id` в адресе — создание нового.
 *
 * Слева (на телефоне — ниже) форма, справа записавшиеся. На телефоне
 * участники идут первыми: в день игры организатор открывает событие, чтобы
 * отметить, кто заплатил, а не чтобы править описание.
 */
export const EventEditorPage = observer(() => {
  const { id } = useParams()
  const { eventEditor: editor, eventParticipants } = useStore()
  const { t, i18n } = useTranslation()
  const { message } = App.useApp()
  const errorText = useErrorText()
  const navigate = useNavigate()

  useEffect(() => {
    if (id) {
      void editor.load(id)
      void eventParticipants.load(id)
    } else {
      editor.startNew()
    }
    return () => {
      editor.cancel()
      eventParticipants.cancel()
    }
  }, [id, editor, eventParticipants])

  const event = editor.event
  // Новый объект на каждый рендер заставил бы форму сравнивать с «новым» исходником.
  const initial = useMemo(() => (event ? fromEvent(event) : emptyEventForm()), [event])

  /**
   * Ошибка сохранения, у которой нет поля в форме (сервер отказал в смене
   * статуса, сеть), — общим сообщением над формой. Ошибки полей форма
   * покажет сама у полей.
   */
  const saveError = editor.saveError
  const generalError =
    saveError &&
    !Object.keys(saveError.fields).some((key) =>
      (EVENT_FORM_FIELDS as readonly string[]).includes(eventFormField(key.split('.'))),
    )
      ? saveError
      : null

  const submit = async (submission: EventSubmission): Promise<Record<string, string>> => {
    if (submission.kind === 'create') {
      const createdId = await editor.create(submission.input)
      if (createdId) {
        void message.success(t('organizer.saved'))
        void navigate(`/organizer/events/${createdId}`, { replace: true })
        return {}
      }
    } else if (await editor.update(submission.input)) {
      void message.success(t('organizer.saved'))
      return {}
    }
    return editor.saveError?.fields ?? {}
  }

  const runAction = async (action: () => Promise<boolean>, successText: string) => {
    if (await action()) void message.success(successText)
  }

  if (id && editor.status === 'error' && editor.error) {
    return (
      <ErrorState
        message={errorText(editor.error)}
        action={{ label: t('common.retry'), onClick: () => void editor.load(id) }}
      />
    )
  }

  if (id && !event) return <Skeleton active paragraph={{ rows: 10 }} />

  const startsInFuture = event ? new Date(event.startsAt).getTime() > Date.now() : false
  const showParticipants = event !== null && event.status !== 'draft'

  return (
    <div className="flex flex-col gap-6">
      <Link to="/organizer">← {t('organizer.back')}</Link>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <Typography.Title level={2} className="!mb-0 min-w-0 break-words">
            {event ? event.title : t('organizer.newTitle')}
          </Typography.Title>
          {event ? <EventStatusTag status={event.status} /> : null}
        </div>
        {event ? (
          <Typography.Text type="secondary">
            {formatDateTime(event.startsAt, i18n.language)} · {event.venue.name}
          </Typography.Text>
        ) : null}

        {event ? (
          <div className="flex flex-wrap gap-2">
            {event.status === 'draft' ? (
              <Button
                type="primary"
                loading={editor.saving}
                onClick={() => void runAction(() => editor.publish(), t('organizer.published'))}
              >
                {t('organizer.publish')}
              </Button>
            ) : null}
            {event.status === 'published' ? (
              <Tooltip title={editor.canUnpublish ? null : t('organizer.unpublishBlocked')}>
                <Button
                  disabled={!editor.canUnpublish}
                  loading={editor.saving}
                  onClick={() =>
                    void runAction(() => editor.unpublish(), t('organizer.unpublished'))
                  }
                >
                  {t('organizer.unpublish')}
                </Button>
              </Tooltip>
            ) : null}
            {event.status === 'published' || event.status === 'completed' ? (
              <Button onClick={() => void navigate(`/events/${event.id}`)}>
                {t('organizer.openPublic')}
              </Button>
            ) : null}
            {editor.isEditable ? (
              <Popconfirm
                title={t('organizer.cancelEventConfirm')}
                description={t('organizer.cancelEventHint')}
                okText={t('organizer.cancelEventYes')}
                cancelText={t('organizer.cancelEventNo')}
                okButtonProps={{ danger: true }}
                onConfirm={async () => {
                  await runAction(() => editor.cancelEvent(), t('organizer.eventCancelled'))
                  if (id) await eventParticipants.load(id)
                }}
              >
                <Button danger>{t('organizer.cancelEvent')}</Button>
              </Popconfirm>
            ) : null}
          </div>
        ) : null}
      </div>

      {event?.status === 'draft' ? (
        <Alert type="info" showIcon title={t('organizer.draftHint')} />
      ) : null}
      {event?.status === 'cancelled' ? (
        <Alert type="warning" showIcon title={t('organizer.readOnlyCancelled')} />
      ) : null}
      {event?.status === 'completed' ? (
        <Alert type="info" showIcon title={t('organizer.readOnlyCompleted')} />
      ) : null}
      {generalError ? (
        <Alert
          type="error"
          showIcon
          closable
          title={errorText(generalError)}
          onClose={() => editor.resetSaveError()}
        />
      ) : null}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        {showParticipants ? (
          <div className="lg:sticky lg:top-6 lg:col-start-2 lg:row-start-1">
            <ParticipantsPanel canCancel={event.status === 'published' && startsInFuture} />
          </div>
        ) : null}
        <div className="lg:col-start-1 lg:row-start-1">
          <EventForm
            key={event?.id ?? 'new'}
            initial={initial}
            mode={event ? 'edit' : 'create'}
            disabled={event !== null && !editor.isEditable}
            saving={editor.saving}
            onSubmit={submit}
          />
        </div>
      </div>
    </div>
  )
})
