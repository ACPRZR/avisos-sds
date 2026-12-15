import { create } from 'zustand'
import type { IndicatorId } from '@shared/domain/types'

/**
 * Estado de la vista de casos urgentes (no se comparte ni se guarda): área, filtro y posición
 * en la pila. Vive fuera de los componentes para que al cerrar el Foco se vuelva al mismo lugar.
 */

export type Scope = 'area' | 'all'
export type Filter = 'all' | IndicatorId
export type Origin = { x: number; y: number; width: number; height: number }

type ViewStore = {
  scope: Scope
  filter: Filter
  index: number
  /** Dónde estaba el código al abrir el Foco (para que viaje desde ahí al centro). */
  focusOrigin: Origin | null
  /** La pila debe entrar desde el fondo (al venir de la bienvenida). */
  playEntry: boolean
  setScope: (scope: Scope) => void
  setFilter: (filter: Filter) => void
  setIndex: (index: number) => void
  setFocusOrigin: (origin: Origin | null) => void
  setPlayEntry: (play: boolean) => void
}

export const useViewStore = create<ViewStore>()((set) => ({
  scope: 'area',
  filter: 'all',
  index: 0,
  focusOrigin: null,
  playEntry: false,
  setScope: (scope) => set({ scope, index: 0 }),
  setFilter: (filter) => set({ filter, index: 0 }),
  setIndex: (index) => set({ index }),
  setFocusOrigin: (focusOrigin) => set({ focusOrigin }),
  setPlayEntry: (playEntry) => set({ playEntry })
}))
