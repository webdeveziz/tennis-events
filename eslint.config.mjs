import js from '@eslint/js'
import tseslint from 'typescript-eslint'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import globals from 'globals'

/**
 * Конфигурация ESLint.
 *
 * Здесь не только стиль. Главная ценность этого файла — секция «границы
 * слоёв»: правила из CLAUDE.md переведены в проверки, которые падают при
 * сборке, а не остаются договорённостью, про которую забыли через месяц.
 *
 * Если линтер ругается на импорт — это не формальность. Это значит, что
 * зависимость пошла вверх или вбок, и дальше её будет только труднее
 * распутать.
 */

/** Собрать сообщение запрета так, чтобы оно объясняло причину, а не просто запрещало. */
const deny = (patterns) => ['error', { patterns }]

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/build/**',
      '**/node_modules/**',
      '**/.yarn/**',
      'apps/api/prisma/migrations/**',
    ],
  },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  // ───────────────────────────── общее ─────────────────────────────
  {
    rules: {
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-param-reassign': 'error',
      'prefer-const': 'error',
      'object-shorthand': 'error',

      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' },
      ],
      // `any` отключает проверку типов ровно там, где она нужнее всего.
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
      ],
      // Интерфейсы доменных сущностей пишем без префикса I: Event, не IEvent.
      '@typescript-eslint/naming-convention': [
        'error',
        { selector: 'interface', format: ['PascalCase'], custom: { regex: '^I[A-Z]', match: false } },
      ],
    },
  },

  // ───────────────────────── бэкенд: общее ─────────────────────────
  {
    files: ['apps/api/**/*.ts'],
    languageOptions: {
      globals: globals.node,
    },
  },

  // Скрипты и точка входа имеют право писать в консоль.
  {
    files: ['apps/api/prisma/seed.ts', 'apps/api/src/config/env.ts'],
    rules: { 'no-console': 'off' },
  },

  /**
   * Prisma живёт только в репозитории.
   *
   * Контроллер или сервис, напрямую дёргающий базу, ломает единственное
   * место, где видно все запросы домена сразу.
   */
  {
    files: ['apps/api/src/modules/**/*.ts'],
    ignores: ['apps/api/src/modules/**/*.repository.ts'],
    rules: {
      /**
       * Берём версию правила из typescript-eslint ради allowTypeImports:
       * `import type { User }` разрешён — тип исчезает при компиляции и
       * зависимости во время выполнения не создаёт. Запрещён именно
       * доступ к клиенту, то есть к базе.
       */
      'no-restricted-imports': 'off',
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/db/prisma', '**/db/prisma.js', '@prisma/client'],
              allowTypeImports: true,
              message:
                'Обращаться к Prisma может только <domain>.repository.ts. Добавь туда метод и позови его.',
            },
          ],
        },
      ],
    },
  },

  /**
   * Сервис не знает про HTTP.
   *
   * Ни req, ни res, ни статус-кодов: ошибки — через классы из errors/,
   * в HTTP их превращает общий обработчик.
   */
  {
    files: ['apps/api/src/modules/**/*.service.ts', 'apps/api/src/modules/**/*.repository.ts'],
    rules: {
      'no-restricted-imports': deny([
        {
          group: ['express', 'express-*'],
          message:
            'Сервис и репозиторий не знают про HTTP. Разбор запроса и коды ответов — в контроллере.',
        },
      ]),
    },
  },

  // ───────────────────────── фронтенд: общее ─────────────────────────
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    languageOptions: {
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },

  /**
   * Компонент не ходит в сеть.
   *
   * Экран читает стор и вызывает его метод. Запрос, спрятанный в
   * useEffect, невозможно переиспользовать и невозможно протестировать
   * без поднятого сервера.
   */
  {
    files: ['apps/web/src/scenes/**/*.{ts,tsx}', 'apps/web/src/components/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': deny([
        {
          group: ['**/services/*', '**/services/**', 'axios'],
          message: 'Компонент не ходит в сеть. Вызови метод стора, а он позовёт сервис.',
        },
      ]),
      'no-restricted-globals': [
        'error',
        { name: 'fetch', message: 'Сеть живёт в services/, а экран работает через стор.' },
      ],
    },
  },

  /**
   * Стор не знает про React и про интерфейс.
   * Иначе состояние становится невозможно проверить без рендера.
   */
  {
    files: ['apps/web/src/stores/**/*.ts'],
    rules: {
      'no-restricted-imports': deny([
        {
          group: ['react', 'react-dom', 'react-router*', 'antd', 'antd/*', '@ant-design/*'],
          message: 'Стор не знает про React и antd. Он знает только про данные.',
        },
      ]),
    },
  },

  /**
   * Сервис — чистая обёртка над HTTP: запрос, разбор ответа, типы.
   * Знание про стор делает их взаимной зависимостью, из которой
   * потом не выбраться.
   */
  {
    files: ['apps/web/src/services/**/*.ts'],
    rules: {
      'no-restricted-imports': deny([
        {
          group: ['**/stores/*', '**/stores/**', 'react', 'antd', 'antd/*'],
          message: 'Сервис не знает ни про стор, ни про интерфейс.',
        },
      ]),
    },
  },

  /** utils/ — чистые функции. Их должно быть можно позвать из теста без единого мока. */
  {
    files: ['apps/web/src/utils/**/*.ts'],
    rules: {
      'no-restricted-imports': deny([
        {
          group: [
            'react',
            'react-dom',
            'antd',
            'antd/*',
            'mobx',
            'three',
            '**/stores/**',
            '**/services/**',
          ],
          message: 'utils/ не знает ни про что. Если нужна зависимость — функции здесь не место.',
        },
      ]),
    },
  },

  /**
   * components/ переживает смену предметной области.
   * EventCard знает про теннис, поэтому он в scenes/ui, а не здесь.
   */
  {
    files: ['apps/web/src/components/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': deny([
        {
          group: ['**/stores/**', '**/scenes/**', '@tennis/shared'],
          message:
            'components/ не знает про домен. Доменный компонент живёт в scenes/ui и получает данные пропсами.',
        },
      ]),
    },
  },

  // Конфиги сборки выполняются в Node, им браузерные глобальные не нужны.
  {
    files: ['**/*.config.{ts,mts,js,mjs}', 'eslint.config.mjs'],
    languageOptions: { globals: globals.node },
    rules: { 'no-console': 'off' },
  },
)
