import type { RootStore } from '@/stores/RootStore'
import { BookingFlowManager } from './BookingFlowManager'
import type { Navigator } from './types'

export const createManagers = (root: RootStore, navigator: Navigator) => ({
  bookingFlow: new BookingFlowManager(root, navigator),
})

export type Managers = ReturnType<typeof createManagers>

export type { Navigator } from './types'
