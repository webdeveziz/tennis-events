import dayjs from 'dayjs'
import 'dayjs/locale/ru'
import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import type { Language } from '@/config/constants'
import { DEFAULT_LANGUAGE, LANGUAGE_STORAGE_KEY, SUPPORTED_LANGUAGES } from '@/config/constants'
import { en } from './locales/en'
import { ru } from './locales/ru'

/**
 * Переводы интерфейса.
 *
 * Словари — обычные TS-объекты, а не JSON: опечатку в ключе `t('catalog.titel')`
 * TypeScript поймает при сборке (см. объявление типов ниже).
 */

const isLanguage = (value: string | null): value is Language =>
  value !== null && (SUPPORTED_LANGUAGES as readonly string[]).includes(value)

/** localStorage может быть недоступен (приватный режим) — тогда язык по умолчанию. */
const readStoredLanguage = (): Language => {
  try {
    const stored = localStorage.getItem(LANGUAGE_STORAGE_KEY)
    return isLanguage(stored) ? stored : DEFAULT_LANGUAGE
  } catch {
    return DEFAULT_LANGUAGE
  }
}

export const changeLanguage = async (language: Language): Promise<void> => {
  await i18n.changeLanguage(language)
  document.documentElement.lang = language
  dayjs.locale(language)
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, language)
  } catch {
    // Не запомнили — не страшно: при следующем входе язык будет по умолчанию.
  }
}

const initialLanguage = readStoredLanguage()
document.documentElement.lang = initialLanguage
/**
 * Календарь antd (выбор даты события) берёт названия месяцев и дней недели у
 * dayjs, а не у i18next: язык нужно переключать в обоих местах.
 */
dayjs.locale(initialLanguage)

void i18n.use(initReactI18next).init({
  resources: {
    ru: { translation: ru },
    en: { translation: en },
  },
  lng: initialLanguage,
  fallbackLng: DEFAULT_LANGUAGE,
  // React сам экранирует вывод, второй раз экранировать не нужно.
  interpolation: { escapeValue: false },
})

declare module 'i18next' {
  interface CustomTypeOptions {
    resources: { translation: typeof ru }
  }
}

export { i18n }
