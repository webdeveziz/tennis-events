import { Select } from 'antd'
import { useTranslation } from 'react-i18next'
import type { Language } from '@/config/constants'
import { SUPPORTED_LANGUAGES } from '@/config/constants'
import { changeLanguage } from '@/i18n'

export const LanguageSwitch = () => {
  const { t, i18n } = useTranslation()

  return (
    <Select
      size="small"
      variant="borderless"
      aria-label={t('language.label')}
      value={i18n.language as Language}
      onChange={(language) => void changeLanguage(language)}
      // В шапке — короткий код, чтобы она помещалась на телефоне; полное название — в списке.
      labelRender={({ value }) => String(value).toUpperCase()}
      popupMatchSelectWidth={false}
      options={SUPPORTED_LANGUAGES.map((language) => ({
        value: language,
        label: t(`language.${language}`),
      }))}
    />
  )
}
