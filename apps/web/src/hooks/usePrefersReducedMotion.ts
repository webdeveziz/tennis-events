import { useSyncExternalStore } from 'react'

/**
 * Попросил ли пользователь систему уменьшить движение на экране.
 *
 * Это не прихоть: у части людей анимация вызывает головокружение и
 * тошноту. Настройка живёт в ОС, и уважать её — обязанность интерфейса.
 * Значение обновляется на лету, если пользователь переключит её, не
 * закрывая страницу.
 */
const QUERY = '(prefers-reduced-motion: reduce)'

const subscribe = (onChange: () => void): (() => void) => {
  const media = window.matchMedia(QUERY)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

const getSnapshot = (): boolean => window.matchMedia(QUERY).matches

export const usePrefersReducedMotion = (): boolean => useSyncExternalStore(subscribe, getSnapshot)
