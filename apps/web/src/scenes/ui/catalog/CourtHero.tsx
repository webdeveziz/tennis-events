import { useEffect, useRef, useState } from 'react'
import { DragOutlined } from '@ant-design/icons'
import { Typography } from 'antd'
import { useTranslation } from 'react-i18next'
import { usePrefersReducedMotion } from '@/hooks/usePrefersReducedMotion'
import type { CourtScene } from '@/scenes/3d/court/CourtScene'
import { pickQuality } from '@/scenes/3d/court/quality'

/**
 * Баннер над каталогом с 3D-стадионом — на всю ширину окна. Стадион можно
 * повернуть мышью или пальцем; пока за него не взялись, внизу подсказка.
 *
 * React здесь отвечает только за жизненный цикл сцены: загрузить,
 * создать, передать размер и видимость, уничтожить. Что и как рисуется —
 * дело класса `CourtScene`.
 *
 * Three.js весит больше всего остального приложения, поэтому сцена
 * грузится отдельным файлом и уже после того, как страница отрисована.
 * До этого — и навсегда, если WebGL недоступен, — виден градиент: тот же
 * фон, на котором потом проявляется корт.
 */
export const CourtHero = () => {
  const { t } = useTranslation()
  const containerRef = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<CourtScene | null>(null)
  const [ready, setReady] = useState(false)
  const [touched, setTouched] = useState(false)

  const reducedMotion = usePrefersReducedMotion()
  /**
   * Сцена создаётся один раз, а настройка может поменяться позже. Через
   * ref эффект создания читает актуальное значение, не перезапускаясь
   * (иначе каждое переключение настройки пересоздавало бы сцену целиком).
   */
  const reducedMotionRef = useRef(reducedMotion)

  useEffect(() => {
    reducedMotionRef.current = reducedMotion
    sceneRef.current?.setReducedMotion(reducedMotion)
  }, [reducedMotion])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    let disposed = false
    let resizeObserver: ResizeObserver | null = null
    let intersectionObserver: IntersectionObserver | null = null

    import('@/scenes/3d/court/CourtScene')
      .then(({ CourtScene }) => {
        // Пока файл грузился, пользователь мог уйти со страницы.
        if (disposed) return

        let scene: CourtScene
        try {
          scene = new CourtScene({
            reducedMotion: reducedMotionRef.current,
            onFirstInteraction: () => setTouched(true),
            quality: pickQuality({
              viewportWidth: window.innerWidth,
              hardwareConcurrency: navigator.hardwareConcurrency,
            }),
          })
        } catch {
          // WebGL выключен или недоступен — остаётся заглушка, и это нормально.
          return
        }

        sceneRef.current = scene
        scene.canvas.className = 'block size-full'
        container.appendChild(scene.canvas)

        resizeObserver = new ResizeObserver(([entry]) => {
          if (!entry) return
          const { width, height } = entry.contentRect
          scene.setSize(width, height, window.devicePixelRatio)
        })
        resizeObserver.observe(container)

        intersectionObserver = new IntersectionObserver(([entry]) => {
          if (entry) scene.setInView(entry.isIntersecting)
        })
        intersectionObserver.observe(container)

        setReady(true)
      })
      .catch(() => {
        // Файл сцены не загрузился (сеть) — тоже остаётся заглушка.
      })

    return () => {
      disposed = true
      resizeObserver?.disconnect()
      intersectionObserver?.disconnect()
      sceneRef.current?.dispose()
      sceneRef.current = null
    }
  }, [])

  return (
    // Высота — от высоты окна: на телефоне стадион занимает большую часть
    // экрана, но край каталога под ним всё равно виден и зовёт прокрутить.
    <section className="relative h-[clamp(420px,72svh,820px)] overflow-hidden bg-gradient-to-b from-dusk-sky to-dusk-glow">
      <div
        ref={containerRef}
        aria-hidden
        className={`absolute inset-0 transition-opacity duration-1000 ${ready ? 'opacity-100' : 'opacity-0'}`}
      />
      {/* Затемнение снизу и слева — чтобы текст читался поверх любой части стадиона. */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
      <div className="pointer-events-none absolute inset-0 hidden bg-gradient-to-r from-black/45 via-transparent to-transparent sm:block" />

      {/* Текст не ловит указатель: стадион под ним тоже можно тянуть. */}
      <div className="pointer-events-none relative mx-auto flex h-full max-w-6xl flex-col justify-end gap-3 px-4 pb-8 sm:pb-12">
        <div className="flex max-w-xl flex-col gap-3">
          <Typography.Title
            level={1}
            className="!mb-0 !text-4xl !leading-tight !text-white sm:!text-5xl"
          >
            {t('hero.title')}
          </Typography.Title>
          <Typography.Text className="!text-base !text-white/85 sm:!text-lg">
            {t('hero.subtitle')}
          </Typography.Text>
        </div>

        {ready && !touched ? (
          <span className="flex items-center gap-2 self-start rounded-full bg-black/35 px-3 py-1 text-sm text-white/85 backdrop-blur-sm sm:self-end">
            <DragOutlined aria-hidden />
            {t('hero.dragHint')}
          </span>
        ) : null}
      </div>
    </section>
  )
}
