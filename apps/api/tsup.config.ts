import { defineConfig } from 'tsup'

/**
 * Сборка API в один файл dist/server.js.
 *
 * @tennis/shared отдаёт наружу исходники на TypeScript (main: ./src/index.ts),
 * а tsup по умолчанию оставляет пакеты из dependencies внешними импортами.
 * Тогда собранный сервер пытается загрузить .ts-файлы из packages/shared и
 * падает с ERR_MODULE_NOT_FOUND. Поэтому shared вклеиваем в сборку, а
 * остальные зависимости по-прежнему берутся из node_modules.
 */
export default defineConfig({
  entry: ['src/server.ts'],
  format: ['esm'],
  target: 'node22',
  clean: true,
  noExternal: ['@tennis/shared'],
})
