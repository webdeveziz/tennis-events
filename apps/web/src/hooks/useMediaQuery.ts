import { useCallback, useSyncExternalStore } from 'react'

/**
 * Совпадает ли сейчас медиа-запрос, — с обновлением на лету (поворот
 * телефона, изменение окна). Например: `useMediaQuery('(max-width: 639px)')`.
 */
export const useMediaQuery = (query: string): boolean => {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const media = window.matchMedia(query)
      media.addEventListener('change', onChange)
      return () => media.removeEventListener('change', onChange)
    },
    [query],
  )

  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches)
}
