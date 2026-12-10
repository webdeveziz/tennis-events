import { createApp } from './app.js'
import { env } from './config/env.js'
import { logger } from './lib/logger.js'
import { disconnectPrisma, prisma } from './db/prisma.js'
import { EXPIRY_SWEEP_INTERVAL_MS } from './config/booking.js'
import { startRecurringTask } from './lib/scheduler.js'
import { expireOverdueBookings } from './modules/bookings/index.js'

/**
 * Точка входа.
 *
 * Задача этого файла — поднять сервер и, что не менее важно, корректно
 * его опустить.
 *
 * Зачем нужно «корректно опустить». Когда процесс получает сигнал
 * остановки (Ctrl+C локально, SIGTERM при деплое), в этот момент могут
 * выполняться запросы: кто-то оформляет бронь, идёт транзакция в базе.
 * Если просто убить процесс, такой запрос оборвётся на середине.
 * Поэтому сервер сначала перестаёт принимать НОВЫЕ соединения, даёт
 * доработать текущим, закрывает базу и только потом выходит.
 */

const start = async (): Promise<void> => {
  // Падаем сразу, если база недоступна: лучше не подняться совсем,
  // чем принимать запросы и отвечать на каждый пятисоткой.
  try {
    await prisma.$connect()
    logger.info('База данных подключена')
  } catch (error) {
    logger.error({ err: error }, 'Не удалось подключиться к базе. Проверь DATABASE_URL')
    process.exit(1)
  }

  const app = createApp()
  const server = app.listen(env.PORT, () => {
    logger.info(`API слушает http://localhost:${env.PORT} (${env.NODE_ENV})`)
  })

  /**
   * Фоновая задача: брони, не оплаченные вовремя, отменяются, а их места
   * уходят следующим в очереди. Раз в минуту, внутри этого же процесса.
   */
  const stopExpiry = startRecurringTask('expire-overdue-bookings', EXPIRY_SWEEP_INTERVAL_MS, () =>
    expireOverdueBookings(),
  )

  const shutdown = (signal: string): void => {
    logger.info(`Получен ${signal}, останавливаюсь`)
    // Новые проходы не начинаем; текущий успеет закончиться, пока закрываются соединения.
    stopExpiry()

    server.close(async () => {
      await disconnectPrisma()
      logger.info('Остановлен')
      process.exit(0)
    })

    // Страховка: если за 10 секунд соединения не закрылись сами — выходим.
    setTimeout(() => {
      logger.warn('Остановка затянулась, выхожу принудительно')
      process.exit(1)
    }, 10_000).unref()
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'))
  process.on('SIGINT', () => shutdown('SIGINT'))

  /**
   * Необработанное исключение оставляет процесс в неизвестном состоянии —
   * продолжать работу в нём опаснее, чем перезапуститься.
   */
  process.on('uncaughtException', (error) => {
    logger.fatal({ err: error }, 'Необработанное исключение')
    process.exit(1)
  })

  process.on('unhandledRejection', (reason) => {
    logger.fatal({ err: reason }, 'Необработанный отказ промиса')
    process.exit(1)
  })
}

void start()
