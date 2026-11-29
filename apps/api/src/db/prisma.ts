import { PrismaClient } from '@prisma/client'
import { isDevelopment } from '../config/env.js'

/**
 * Клиент базы данных.
 *
 * Prisma — это ORM: вместо того чтобы писать SQL строками, мы описываем
 * таблицы в prisma/schema.prisma, а Prisma генерирует по этому описанию
 * типизированный клиент. То есть `prisma.event.findMany(...)` знает, какие
 * у события поля, и TypeScript подскажет ошибку ещё до запуска.
 *
 * Клиент создаётся ОДИН раз на процесс: внутри него пул соединений с
 * PostgreSQL. Если создавать клиент на каждый запрос, соединения быстро
 * закончатся и база начнёт отказывать.
 *
 * Отдельная тонкость для разработки: tsx перезапускает модуль при каждой
 * правке файла, и без globalThis на каждое сохранение создавался бы новый
 * клиент с новым пулом. Поэтому в деве храним его на глобальном объекте,
 * который перезапуск модуля переживает.
 */

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient }

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: isDevelopment ? ['warn', 'error'] : ['error'],
  })

if (isDevelopment) {
  globalForPrisma.prisma = prisma
}

/** Закрыть соединения. Вызывается при остановке сервера. */
export const disconnectPrisma = async (): Promise<void> => {
  await prisma.$disconnect()
}
