import { logger } from './logger.js'

/**
 * Повторяющаяся фоновая задача внутри процесса API.
 *
 * Полноценный планировщик (очередь задач, cron) пока не нужен: задача одна
 * и простая. Но у наивного `setInterval` две проблемы, и здесь они закрыты.
 *
 * 1. Наложение. Если проход длится дольше интервала (база медленно
 *    отвечает), `setInterval` запустит следующий поверх незаконченного.
 *    Здесь следующий запуск планируется только после окончания текущего.
 *
 * 2. Падение. Ошибка внутри задачи не должна ни уронить процесс, ни
 *    остановить следующие запуски — она пишется в лог, и через интервал
 *    задача пробует снова.
 *
 * Задача обязана быть безопасной для одновременного запуска с нескольких
 * экземпляров API: каждый экземпляр запускает свою копию.
 */
export const startRecurringTask = (
  name: string,
  intervalMs: number,
  task: () => Promise<unknown>,
): (() => void) => {
  let timer: NodeJS.Timeout | null = null
  let stopped = false

  const run = async (): Promise<void> => {
    try {
      await task()
    } catch (error) {
      logger.error({ err: error, task: name }, 'Фоновая задача упала')
    }

    if (stopped) return
    timer = setTimeout(() => void run(), intervalMs)
    // Таймер не должен держать процесс живым при остановке сервера.
    timer.unref()
  }

  // Первый запуск — сразу: после деплоя не ждать целый интервал.
  void run()

  return () => {
    stopped = true
    if (timer) clearTimeout(timer)
  }
}
