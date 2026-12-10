import { describe, expect, it, vi } from 'vitest'
import type { BookingDto } from '@tennis/shared'
import type { RootStore } from '@/stores/RootStore'
import { BookingFlowManager } from '../BookingFlowManager'
import type { Navigator } from '../types'

/**
 * Сценарий проверяется на подставных сторах: менеджеру важно только,
 * КАКИЕ методы и в каком порядке он зовёт, а не как сторы ходят в сеть.
 */
const setup = (options: { authenticated: boolean; created?: Partial<BookingDto> | null }) => {
  const root = {
    auth: { isAuthenticated: options.authenticated },
    bookings: {
      create: vi
        .fn()
        .mockResolvedValue(
          options.created === null ? null : { id: 'b1', status: 'pending', ...options.created },
        ),
    },
    eventDetails: { reload: vi.fn().mockResolvedValue(undefined) },
    payment: {
      open: vi.fn().mockResolvedValue(undefined),
      start: vi.fn().mockResolvedValue('https://pay.example/checkout'),
    },
  }
  const navigator: Navigator = { go: vi.fn(), leave: vi.fn() }
  const manager = new BookingFlowManager(root as unknown as RootStore, navigator)

  return { root, navigator, manager }
}

describe('BookingFlowManager.join', () => {
  it('гостя отправляет на вход с адресом возврата и ничего не создаёт', async () => {
    const { root, navigator, manager } = setup({ authenticated: false })

    await manager.join('e1')

    expect(navigator.go).toHaveBeenCalledWith('/login', { from: '/events/e1' })
    expect(root.bookings.create).not.toHaveBeenCalled()
  })

  it('после записи на место обновляет карточку и открывает оплату', async () => {
    const { root, manager } = setup({ authenticated: true })

    await manager.join('e1')

    expect(root.bookings.create).toHaveBeenCalledWith('e1')
    expect(root.eventDetails.reload).toHaveBeenCalled()
    expect(root.payment.open).toHaveBeenCalledWith('b1')
  })

  it('лист ожидания и бесплатное событие оплату не открывают', async () => {
    for (const status of ['waitlisted', 'paid'] as const) {
      const { root, manager } = setup({ authenticated: true, created: { status } })

      await manager.join('e1')

      expect(root.eventDetails.reload).toHaveBeenCalled()
      expect(root.payment.open).not.toHaveBeenCalled()
    }
  })

  it('при ошибке записи ничего дальше не делает', async () => {
    const { root, manager } = setup({ authenticated: true, created: null })

    await manager.join('e1')

    expect(root.eventDetails.reload).not.toHaveBeenCalled()
    expect(root.payment.open).not.toHaveBeenCalled()
  })
})

describe('BookingFlowManager.pay', () => {
  it('уводит на страницу провайдера', async () => {
    const { navigator, manager } = setup({ authenticated: true })

    await manager.pay()

    expect(navigator.leave).toHaveBeenCalledWith('https://pay.example/checkout')
  })

  it('без адреса оплаты никуда не уводит', async () => {
    const { root, navigator, manager } = setup({ authenticated: true })
    root.payment.start.mockResolvedValue(null)

    await manager.pay()

    expect(navigator.leave).not.toHaveBeenCalled()
  })
})
