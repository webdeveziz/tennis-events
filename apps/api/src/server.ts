import { createApp } from './app.js'
import { env } from './config/env.js'
import { logger } from './lib/logger.js'
import { disconnectPrisma, prisma } from './db/prisma.js'
import { EXPIRY_SWEEP_INTERVAL_MS } from './config/booking.js'
import { COMPLETE_SWEEP_INTERVAL_MS } from './config/events.js'
import { EMAIL_SWEEP_INTERVAL_MS } from './config/notifications.js'
import { startRecurringTask } from './lib/scheduler.js'
import {
  confirmPendingForOnsitePayment,
  expireOverdueBookings,
  remindUpcomingDeadlines,
} from './modules/bookings/index.js'
import { sendPendingEmails } from './modules/notifications/index.js'
import { completeFinishedEvents } from './modules/events/index.js'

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

  // Перешли на оплату на месте — брони, ждавшие онлайн-оплаты, закрепляются,
  // иначе фоновая задача отменила бы их по сроку оплаты.
  await confirmPendingForOnsitePayment()
  logger.info(`Оплата участия: ${env.PAYMENT_MODE === 'onsite' ? 'на месте' : 'на сайте'}`)

  const app = createApp()
  const server = app.listen(env.PORT, () => {
    logger.info(`API слушает http://localhost:${env.PORT} (${env.NODE_ENV})`)
  })

  /**
   * Фоновые задачи — раз в минуту, внутри этого же процесса (lib/scheduler.ts):
   *  - брони, не оплаченные вовремя, отменяются, их места уходят очереди,
   *    а тем, у кого срок вот-вот истечёт, уходит напоминание;
   *  - закончившиеся события переводятся в completed;
   *  - накопившиеся уведомления отправляются письмами (чаще — раз в 15 с).
   */
  const stopTasks = [
    startRecurringTask('expire-overdue-bookings', EXPIRY_SWEEP_INTERVAL_MS, () =>
      expireOverdueBookings(),
    ),
    startRecurringTask('complete-finished-events', COMPLETE_SWEEP_INTERVAL_MS, () =>
      completeFinishedEvents(),
    ),
    startRecurringTask('remind-payment-deadlines', EXPIRY_SWEEP_INTERVAL_MS, () =>
      remindUpcomingDeadlines(),
    ),
    startRecurringTask('send-notification-emails', EMAIL_SWEEP_INTERVAL_MS, () =>
      sendPendingEmails(),
    ),
  ]

  const shutdown = (signal: string): void => {
    logger.info(`Получен ${signal}, останавливаюсь`)
    // Новые проходы не начинаем; текущий успеет закончиться, пока закрываются соединения.
    stopTasks.forEach((stop) => stop())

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
