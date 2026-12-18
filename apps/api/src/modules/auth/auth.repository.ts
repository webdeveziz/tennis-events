import type { EmailVerificationToken, Prisma, RefreshToken, User } from '@prisma/client'
import { prisma } from '../../db/prisma.js'

/**
 * Слой доступа к данным.
 *
 * ЕДИНСТВЕННОЕ место в домене auth, где встречается слово `prisma`.
 * Если оно попалось в сервисе или контроллере — это ошибка слоёв.
 *
 * Зачем такая строгость. Репозиторий — это граница, за которой начинается
 * конкретная база. Пока запросы собраны здесь, их видно все сразу: легко
 * найти недостающий индекс, легко заменить Prisma на что-то другое, легко
 * подменить в тесте. Размазанные по сервисам вызовы такой возможности
 * не дают.
 *
 * Здесь нет бизнес-правил: функции только читают и пишут. Решение «можно
 * ли этому пользователю войти» принимает сервис.
 */

export const findUserByEmail = (email: string): Promise<User | null> =>
  prisma.user.findUnique({ where: { email } })

export const findUserById = (id: string): Promise<User | null> =>
  prisma.user.findUnique({ where: { id } })

export const createUser = (data: Prisma.UserCreateInput): Promise<User> =>
  prisma.user.create({ data })

export const updateUser = (id: string, data: Prisma.UserUpdateInput): Promise<User> =>
  prisma.user.update({ where: { id }, data })

export const saveRefreshToken = (params: {
  userId: string
  tokenHash: string
  expiresAt: Date
  userAgent?: string
}): Promise<RefreshToken> =>
  prisma.refreshToken.create({
    data: {
      userId: params.userId,
      tokenHash: params.tokenHash,
      expiresAt: params.expiresAt,
      userAgent: params.userAgent ?? null,
    },
  })

/** Ищем вместе с владельцем: при обновлении сессии нужны оба. */
export const findRefreshToken = (
  tokenHash: string,
): Promise<(RefreshToken & { user: User }) | null> =>
  prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  })

/**
 * Токены не удаляем, а помечаем отозванными: по журналу видно, когда и
 * какая сессия закончилась. Физическую уборку делает deleteExpiredTokens.
 */
export const revokeRefreshToken = async (id: string): Promise<void> => {
  await prisma.refreshToken.update({
    where: { id },
    data: { revokedAt: new Date() },
  })
}

/**
 * Забрать refresh-токен для ротации: отозвать его, ТОЛЬКО если он ещё жив.
 *
 * Проверка и отзыв — один UPDATE с условием, поэтому из двух одновременных
 * запросов с одним токеном выиграет ровно один (true), второй получит false.
 * Раньше было «прочитать → проверить → отозвать», и оба запроса успевали
 * увидеть «не отозван» и оба получали новые токены.
 */
export const consumeRefreshToken = async (tokenHash: string): Promise<boolean> => {
  const { count } = await prisma.refreshToken.updateMany({
    where: { tokenHash, revokedAt: null, expiresAt: { gt: new Date() } },
    data: { revokedAt: new Date() },
  })
  return count === 1
}

/** Выход со всех устройств. */
export const revokeAllUserTokens = async (userId: string): Promise<void> => {
  await prisma.refreshToken.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  })
}

/** Уборка протухших записей. Вызывается по расписанию, не из запроса. */
export const deleteExpiredTokens = async (): Promise<number> => {
  const { count } = await prisma.refreshToken.deleteMany({
    where: { expiresAt: { lt: new Date() } },
  })
  return count
}

/* ── Подтверждение почты ──────────────────────────────────────────────── */

export type Tx = Prisma.TransactionClient

/**
 * Транзакция для сервиса: подтверждение почты меняет две таблицы, и
 * изменения должны примениться вместе. Решает, что входит в транзакцию,
 * сервис — здесь только способ её открыть.
 */
export const transaction = <T>(fn: (tx: Tx) => Promise<T>): Promise<T> => prisma.$transaction(fn)

export const saveEmailVerificationToken = (params: {
  userId: string
  tokenHash: string
  expiresAt: Date
}): Promise<EmailVerificationToken> => prisma.emailVerificationToken.create({ data: params })

/** Последняя выданная ссылка — чтобы не слать письма чаще, чем раз в минуту. */
export const findLatestEmailVerificationToken = (
  userId: string,
): Promise<EmailVerificationToken | null> =>
  prisma.emailVerificationToken.findFirst({ where: { userId }, orderBy: { createdAt: 'desc' } })

export const findEmailVerificationToken = (
  tokenHash: string,
): Promise<(EmailVerificationToken & { user: User }) | null> =>
  prisma.emailVerificationToken.findUnique({ where: { tokenHash }, include: { user: true } })

/**
 * Погасить неиспользованные ссылки пользователя: в силе остаётся только
 * последняя отправленная, старые письма больше ничего не подтверждают.
 */
export const expireUnusedEmailVerificationTokens = async (userId: string, now: Date) => {
  await prisma.emailVerificationToken.updateMany({
    where: { userId, usedAt: null, expiresAt: { gt: now } },
    data: { expiresAt: now },
  })
}

export const markEmailVerificationTokenUsed = async (tx: Tx, id: string, at: Date) => {
  await tx.emailVerificationToken.update({ where: { id }, data: { usedAt: at } })
}

export const markEmailVerified = (tx: Tx, userId: string, at: Date): Promise<User> =>
  tx.user.update({ where: { id: userId }, data: { emailVerifiedAt: at } })
