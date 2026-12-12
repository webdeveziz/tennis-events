import type { User } from '@prisma/client'
import type { CurrentUser, PublicUser } from '@tennis/shared'

/**
 * Превращение строки базы в то, что уходит наружу.
 *
 * Зачем это вообще нужно. Модель Prisma — это ВСЯ строка таблицы, включая
 * passwordHash. Если отдать её в res.json() целиком, хеш пароля окажется
 * в сетевом ответе. Поэтому между базой и ответом всегда стоит явная
 * функция, которая перечисляет поля поимённо: новое поле в таблице не
 * утечёт наружу само по себе — его придётся добавить сюда руками.
 */

/** Полный профиль — отдаём только самому владельцу аккаунта. */
export const toCurrentUser = (user: User): CurrentUser => ({
  id: user.id,
  email: user.email,
  emailVerified: user.emailVerifiedAt !== null,
  displayName: user.displayName,
  phone: user.phone,
  avatarUrl: user.avatarUrl,
  role: user.role,
  level: user.level,
  rating: user.rating,
  createdAt: user.createdAt.toISOString(),
})

/** Урезанный профиль — его видят другие игроки в списке участников. */
export const toPublicUser = (user: User): PublicUser => ({
  id: user.id,
  displayName: user.displayName,
  avatarUrl: user.avatarUrl,
  level: user.level,
  rating: user.rating,
})
