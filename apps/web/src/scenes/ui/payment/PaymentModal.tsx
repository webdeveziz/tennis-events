import { Alert, Button, Drawer, Modal, Radio, Skeleton, Typography } from 'antd'
import { observer } from 'mobx-react-lite'
import { useTranslation } from 'react-i18next'
import type { PaymentMethod } from '@tennis/shared'
import { PHONE_MEDIA_QUERY } from '@/config/layout'
import { useErrorText } from '@/hooks/useErrorText'
import { useManagers } from '@/hooks/useManagers'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { useStore } from '@/hooks/useStore'
import { PriceBreakdown } from './PriceBreakdown'

/**
 * Выбор способа оплаты. Открывается из карточки события и из экрана
 * брони, поэтому живёт в общем каркасе страницы, а не на одном экране.
 *
 * На телефоне это шторка снизу с кнопками во всю ширину: до них достаёт
 * большой палец, а окно посреди экрана на узком телефоне тесное.
 */
export const PaymentModal = observer(() => {
  const { payment } = useStore()
  const { bookingFlow } = useManagers()
  const { t } = useTranslation()
  const errorText = useErrorText()
  const isPhone = useMediaQuery(PHONE_MEDIA_QUERY)

  const commissionLabel = (bps: number) =>
    bps === 0
      ? t('payment.noCommission')
      : t('payment.commissionPercent', { percent: String(bps / 100) })

  const pay = () => void bookingFlow.pay()
  const close = () => payment.close()
  const submitDisabled = !payment.selectedOption

  const body = (
    <>
      {payment.quoteStatus === 'loading' ? <Skeleton active /> : null}

      {payment.quoteError ? (
        <Alert type="error" showIcon title={errorText(payment.quoteError)} />
      ) : null}

      {payment.quote ? (
        <div className="flex flex-col gap-5">
          <Radio.Group
            vertical
            value={payment.method}
            onChange={(event) => payment.select(event.target.value as PaymentMethod)}
          >
            {payment.options.map((option) => (
              <Radio key={option.method} value={option.method} disabled={!option.available}>
                {t(`paymentMethods.${option.method}`)}{' '}
                <Typography.Text type="secondary">
                  —{' '}
                  {option.available
                    ? commissionLabel(option.commissionBps)
                    : t('payment.unavailable')}
                </Typography.Text>
              </Radio>
            ))}
          </Radio.Group>

          {payment.selectedOption ? (
            <PriceBreakdown breakdown={payment.selectedOption.breakdown} />
          ) : null}

          <Typography.Text type="secondary">{t('payment.note')}</Typography.Text>

          {payment.startError ? (
            <Alert type="error" showIcon title={errorText(payment.startError)} />
          ) : null}
        </div>
      ) : null}
    </>
  )

  if (isPhone) {
    return (
      <Drawer
        open={payment.isOpen}
        onClose={close}
        placement="bottom"
        size="auto"
        title={t('payment.title')}
        destroyOnHidden
        footer={
          <div className="flex flex-col gap-2 pb-[env(safe-area-inset-bottom)]">
            <Button
              type="primary"
              size="large"
              block
              disabled={submitDisabled}
              loading={payment.startPending}
              onClick={pay}
            >
              {t('payment.submit')}
            </Button>
            <Button size="large" block onClick={close}>
              {t('payment.cancel')}
            </Button>
          </div>
        }
      >
        {body}
      </Drawer>
    )
  }

  return (
    <Modal
      open={payment.isOpen}
      title={t('payment.title')}
      okText={t('payment.submit')}
      cancelText={t('payment.cancel')}
      onOk={pay}
      onCancel={close}
      okButtonProps={{ disabled: submitDisabled, loading: payment.startPending }}
      destroyOnHidden
    >
      {body}
    </Modal>
  )
})
