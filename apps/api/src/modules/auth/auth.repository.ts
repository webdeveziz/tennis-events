import type { Prisma, RefreshToken, User } from '@prisma/client'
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
