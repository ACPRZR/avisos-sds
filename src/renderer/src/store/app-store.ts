import { create } from 'zustand'
import type { AppState } from '@shared/domain/types'
import type { SetupStatus } from '@shared/ipc-contract'
import { api, errorMessage } from '@renderer/lib/api'

/**
 * Store de la app (T023). El main es la fuente de verdad: aquí solo se guarda el último
 * AppState recibido por `state:changed` y el estado de arranque.
 */

export type Boot = 'loading' | 'setup' | 'ready' | 'error'

type AppStore = {
  boot: Boot
  setup: SetupStatus | null
  state: AppState | null
  error: string | null
  init: () => Promise<void>
}

let unsubscribe: (() => void) | null = null

export const useAppStore = create<AppStore>()((set) => ({
  boot: 'loading',
  setup: null,
  state: null,
  error: null,

  init: async () => {
    if (!unsubscribe) unsubscribe = api.state.onChange((state) => set({ state, boot: 'ready' }))
    try {
      const setup = await api.setup.status()
      if (!setup.configured) {
        set({ setup, boot: 'setup' })
        return
      }
      const state = await api.state.get()
      set({ setup, state, boot: 'ready' })
    } catch (e) {
      set({ boot: 'error', error: errorMessage(e) })
    }
  }
}))
