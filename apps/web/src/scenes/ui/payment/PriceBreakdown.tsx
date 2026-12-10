import { Typography } from 'antd'
import { useTranslation } from 'react-i18next'
import type { PriceBreakdownDto } from '@tennis/shared'
import { formatMoney } from '@/utils/format'

const row = 'flex justify-between gap-4'

/**
 * Разложение суммы: участие, комиссия отдельной строкой, итог.
 * Все три числа пришли с сервера — здесь ничего не складывается.
 */
export const PriceBreakdown = ({ breakdown }: { breakdown: PriceBreakdownDto }) => {
  const { t, i18n } = useTranslation()
  const money = (value: number) => formatMoney(value, i18n.language)

  return (
    <dl className="m-0 flex flex-col gap-1">
      <div className={row}>
        <dt>{t('payment.base')}</dt>
        <dd className="m-0">{money(breakdown.base)}</dd>
      </div>
      <div className={row}>
        <dt>{t('payment.commission')}</dt>
        <dd className="m-0">{money(breakdown.commission)}</dd>
      </div>
      <div className={`${row} mt-1 border-t border-black/10 pt-2`}>
        <dt className="font-semibold">{t('payment.total')}</dt>
        <dd className="m-0">
          <Typography.Text strong>{money(breakdown.total)}</Typography.Text>
        </dd>
      </div>
    </dl>
  )
}
