import { create } from 'zustand'
import type { IndicatorId } from '@shared/domain/types'

/**
 * Estado de la vista de casos urgentes (no se comparte ni se guarda): área, filtro y posición
 * en la pila. Vive fuera de los componentes para que al cerrar el Foco se vuelva al mismo lugar.
 */

export type Scope = 'area' | 'all'
/** Vista de la lista de FCP con casos (FR-029): Pila (casos urgentes) o Círculos (FCP). */
export type Layout = 'stack' | 'grid'
/** Colores de urgencia (FR-023): "heat" = rojo → naranja → ámbar (en prueba); "red" = solo rojos. */
export type UrgencyScale = 'heat' | 'red'
export type Filter = 'all' | IndicatorId
export type Origin = { x: number; y: number; width: number; height: number }

const LAYOUT_KEY = 'indicadores:vista'
const SCALE_KEY = 'indicadores:escala-urgencia'

function savedScale(): UrgencyScale {
  try {
    return localStorage.getItem(SCALE_KEY) === 'red' ? 'red' : 'heat'
  } catch {
    return 'heat'
  }
}

function remember(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Sin almacenamiento local: se recuerda solo mientras la app está abierta.
  }
}

/** Última vista de esta PC (localStorage del renderer; no se comparte). */
function savedLayout(): Layout {
  try {
    return localStorage.getItem(LAYOUT_KEY) === 'grid' ? 'grid' : 'stack'
  } catch {
    return 'stack'
  }
}

type ViewStore = {
  scope: Scope
  layout: Layout
  urgencyScale: UrgencyScale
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
  setLayout: (layout: Layout) => void
  setUrgencyScale: (scale: UrgencyScale) => void
}

export const useViewStore = create<ViewStore>()((set) => ({
  scope: 'area',
  layout: savedLayout(),
  urgencyScale: savedScale(),
  filter: 'all',
  index: 0,
  focusOrigin: null,
  playEntry: false,
  setScope: (scope) => set({ scope, index: 0 }),
  setFilter: (filter) => set({ filter, index: 0 }),
  setIndex: (index) => set({ index }),
  setFocusOrigin: (focusOrigin) => set({ focusOrigin }),
  setPlayEntry: (playEntry) => set({ playEntry }),
  setLayout: (layout) => {
    remember(LAYOUT_KEY, layout)
    set({ layout })
  },
  setUrgencyScale: (urgencyScale) => {
    remember(SCALE_KEY, urgencyScale)
    set({ urgencyScale })
  }
}))
