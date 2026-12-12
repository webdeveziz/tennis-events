import { z } from 'zod'
import { PLAYER_LEVELS } from '../domain/enums.js'

/**
 * Схемы аутентификации.
 *
 * Этими же схемами фронтенд валидирует формы — поэтому сообщения написаны
 * так, чтобы их можно было показать пользователю как есть.
 */

export const passwordSchema = z
  .string()
  .min(8, 'Пароль не короче 8 символов')
  .max(128, 'Пароль не длиннее 128 символов')
  .regex(/[a-zA-Zа-яА-Я]/, 'Добавьте хотя бы одну букву')
  .regex(/\d/, 'Добавьте хотя бы одну цифру')

export const emailSchema = z
  .email('Проверьте адрес почты')
  .max(254)
  .transform((value) => value.trim().toLowerCase())

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  displayName: z
    .string()
    .trim()
    .min(2, 'Имя не короче 2 символов')
    .max(80, 'Имя не длиннее 80 символов'),
  level: z.enum(PLAYER_LEVELS, { error: 'Выберите свой уровень' }).default('beginner'),
})

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Введите пароль'),
})

/** Переход по ссылке из письма «подтвердите почту». */
export const verifyEmailSchema = z.object({
  token: z.string().min(1, 'Ссылка неполная — откройте её из письма целиком'),
})

export const requestPasswordResetSchema = z.object({
  email: emailSchema,
})

export const resetPasswordSchema = z.object({
  token: z.string().min(1),
  password: passwordSchema,
})

export const updateProfileSchema = z.object({
  displayName: z.string().trim().min(2).max(80).optional(),
  phone: z
    .string()
    .trim()
    .regex(/^\+?\d{10,15}$/, 'Телефон в формате +79991234567')
    .optional(),
  level: z.enum(PLAYER_LEVELS, { error: 'Выберите свой уровень' }).optional(),
})

export type RegisterInput = z.infer<typeof registerSchema>
export type LoginInput = z.infer<typeof loginSchema>
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>
export type RequestPasswordResetInput = z.infer<typeof requestPasswordResetSchema>
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>
