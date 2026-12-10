/**
 * Русский словарь — основной. По нему же проверяются ключи: в en.ts
 * TypeScript не даст пропустить ни одного.
 */
export const ru = {
  app: {
    name: 'Tennis Events',
    tagline: 'Любительские турниры рядом с тобой',
  },
  nav: {
    catalog: 'События',
  },
  language: {
    label: 'Язык',
    ru: 'Русский',
    en: 'English',
  },
  auth: {
    login: 'Войти',
    logout: 'Выйти',
    title: 'Вход',
    email: 'Почта',
    password: 'Пароль',
    submit: 'Войти',
    invalidCredentials: 'Неверная почта или пароль',
  },
  catalog: {
    title: 'Ближайшие события',
    level: 'Уровень',
    format: 'Формат',
    anyLevel: 'Любой уровень',
    anyFormat: 'Любой формат',
    seats: 'Мест: {{taken}} из {{max}}',
    full: 'Мест нет — лист ожидания',
    free: 'Бесплатно',
    empty: 'Под эти фильтры событий не нашлось',
  },
  levels: {
    beginner: 'Начинающие',
    intermediate: 'Средний',
    advanced: 'Продвинутые',
  },
  formats: {
    american: 'Американка',
    round_robin: 'Круговая',
    tournament: 'Турнир',
  },
  common: {
    retry: 'Повторить',
  },
  notFound: {
    title: 'Такой страницы нет',
    back: 'На главную',
  },
  errors: {
    network_error: 'Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.',
    unexpected_response: 'Сервер ответил что-то странное. Попробуйте позже.',
    too_many_requests: 'Слишком много попыток. Подождите немного.',
    internal_error: 'На сервере что-то сломалось. Мы уже разбираемся.',
    upstream_error: 'Внешний сервис не отвечает. Попробуйте позже.',
    default: 'Что-то пошло не так.',
  },
} as const
