import 'dotenv/config'
import { z } from 'zod'
import { PAYMENT_MODES } from '@tennis/shared'

/**
 * Переменные окружения.
 *
 * Первая строка файла — загрузка apps/api/.env в process.env. Node сам
 * этого не делает: для него process.env — то, что дал запускающий процесс.
 * В проде файла .env нет, переменные приходят от системы или оркестратора,
 * и тогда эта строка просто ничего не находит и молча проходит дальше.
 *
 * Зачем это нужно. Процесс Node получает настройки через `process.env` —
 * это просто объект со строками, где любое значение может оказаться
 * пустым или отсутствовать. Если читать его напрямую по всему коду, то
 * опечатка в имени переменной обнаружится не при старте, а когда до этой
 * строки дойдёт выполнение — возможно, в проде и под нагрузкой.
 *
 * Поэтому здесь всё читается ОДИН раз при запуске и проверяется схемой.
 * Нет обязательной переменной — процесс падает сразу, с понятным списком
 * того, чего не хватает. Дальше по коду используется типизированный
 * объект `env`, где строки уже превращены в числа и булевы значения.
 */

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),

  DATABASE_URL: z.string().min(1, 'DATABASE_URL обязателен — строка подключения к PostgreSQL'),

  /** Откуда браузеру разрешено слать запросы с куками. Несколько — через запятую. */
  CORS_ORIGIN: z
    .string()
    .default('http://localhost:5173')
    .transform((value) =>
      value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
    ),

  /** Секрет подписи JWT. Короткий секрет подбирается, поэтому минимум 32 символа. */
  JWT_SECRET: z.string().min(32, 'JWT_SECRET должен быть не короче 32 символов'),
  ACCESS_TOKEN_TTL: z.string().default('15m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),

  /**
   * Где игроки платят за участие (подробно — PaymentMode в @tennis/shared).
   * По умолчанию — на месте администратору: так платформа работает, пока
   * онлайн-оплата не запущена. online — оплата на сайте через провайдера.
   */
  PAYMENT_MODE: z.enum(PAYMENT_MODES).default('onsite'),
  PAYMENT_PROVIDER: z.enum(['mock', 'yookassa']).default('mock'),
  YOOKASSA_SHOP_ID: z.string().optional(),
  YOOKASSA_SECRET_KEY: z.string().optional(),

  APP_PUBLIC_URL: z.url().default('http://localhost:5173'),

  /** mock — письма в лог и в dev-ящик, никуда не уходят; smtp — настоящая отправка. */
  MAIL_PROVIDER: z.enum(['mock', 'smtp']).default('mock'),
  /** От чьего имени письма: «Tennis Events <noreply@example.com>». */
  MAIL_FROM: z.string().default('Tennis Events <noreply@tennis.local>'),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(587),
  /** true — TLS с первого байта (обычно порт 465); false — STARTTLS (обычно 587). */
  SMTP_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
})

const parsed = envSchema.safeParse(process.env)

if (!parsed.success) {
  // Печатаем по-человечески: какая переменная и что с ней не так.
  const problems = parsed.error.issues
    .map((issue) => `  ${issue.path.join('.')}: ${issue.message}`)
    .join('\n')

  console.error(`\nНе удалось прочитать переменные окружения:\n${problems}\n`)
  console.error('Скопируй apps/api/.env.example в apps/api/.env и заполни значения.\n')
  process.exit(1)
}

export const env = parsed.data

export const isProduction = env.NODE_ENV === 'production'
export const isDevelopment = env.NODE_ENV === 'development'

/**
 * Боевой провайдер платежей без ключей работать не может — проверяем это
 * на старте, а не в момент, когда пользователь нажмёт «оплатить».
 */
if (env.PAYMENT_PROVIDER === 'yookassa') {
  const missing = [
    !env.YOOKASSA_SHOP_ID && 'YOOKASSA_SHOP_ID',
    !env.YOOKASSA_SECRET_KEY && 'YOOKASSA_SECRET_KEY',
  ].filter(Boolean)

  if (missing.length > 0) {
    console.error(
      `\nPAYMENT_PROVIDER=yookassa, но не заданы: ${missing.join(', ')}.\n` +
        'Либо заполни их, либо поставь PAYMENT_PROVIDER=mock.\n',
    )
    process.exit(1)
  }
}

/**
 * Заглушка в продакшене — это бесплатные места для всех: на её «платёжной
 * странице» кнопка «оплатить» ничего не списывает. Такую конфигурацию
 * лучше не дать запустить вовсе, чем обнаружить по выручке.
 */
if (env.PAYMENT_PROVIDER === 'mock' && isProduction) {
  console.error('\nPAYMENT_PROVIDER=mock в продакшене запрещён. Подключи yookassa.\n')
  process.exit(1)
}

/**
 * Почта. Без хоста SMTP отправлять некуда — проверяем на старте. Заглушка в
 * продакшене означала бы, что игроки не получают писем о месте из очереди и
 * о сроке оплаты, а узнали бы мы об этом из жалоб.
 */
if (env.MAIL_PROVIDER === 'smtp' && !env.SMTP_HOST) {
  console.error(
    '\nMAIL_PROVIDER=smtp, но не задан SMTP_HOST. Заполни его или поставь MAIL_PROVIDER=mock.\n',
  )
  process.exit(1)
}

if (env.MAIL_PROVIDER === 'mock' && isProduction) {
  console.error(
    '\nMAIL_PROVIDER=mock в продакшене запрещён: письма никуда не уйдут. Настрой smtp.\n',
  )
  process.exit(1)
}
