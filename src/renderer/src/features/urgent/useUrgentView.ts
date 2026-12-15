import { useMemo } from 'react'
import { INDICATOR_IDS, INDICATOR_LABELS } from '@shared/domain/indicator-ids'
import { computeUrgency, type UrgencyRow } from '@shared/domain/urgency'
import type { IndicatorId } from '@shared/domain/types'
import type { FilterItem } from '@renderer/components/FilterList'
import { useAppStore } from '@renderer/store/app-store'
import { useViewStore, type Filter, type Scope } from '@renderer/store/view-store'

/**
 * Lo visible en Casos urgentes (T037, T042): FCP del área (o todas), filtro por indicador y
 * urgencia calculada SOLO sobre ese conjunto (spec §7).
 */

export type UrgentView = {
  rows: UrgencyRow[]
  filters: FilterItem[]
  filter: Filter
  scope: Scope
  /** La persona eligió FCP en "Mi área" (si no, Mi área = todas). */
  hasArea: boolean
  /** Para la "porción del área" del Foco. */
  scopeCodes: string[] | 'all'
  indicators: IndicatorId[]
}

export function useUrgentView(): UrgentView | null {
  const state = useAppStore((s) => s.state)
  const scope = useViewStore((s) => s.scope)
  const filter = useViewStore((s) => s.filter)

  return useMemo(() => {
    if (!state) return null
    const area = state.profile?.areaFcpCodes
    const hasArea = Array.isArray(area) && area.length > 0
    const effectiveScope: Scope = scope === 'area' && hasArea ? 'area' : 'all'
    const areaSet = hasArea ? new Set(area) : null
    const visible =
      effectiveScope === 'area' && areaSet
        ? state.fcps.filter((f) => areaSet.has(f.code))
        : state.fcps

    const enabled = INDICATOR_IDS.filter((id) => state.settings.enabledIndicators.includes(id))
    const withCases = enabled
      .map((id) => ({ id, count: visible.filter((f) => (f.outOfZone[id] ?? 0) > 0).length }))
      .filter((x) => x.count > 0)

    // Si el filtro elegido ya no tiene casos (p. ej. al cambiar de área), se vuelve a "Todos".
    const activeFilter: Filter =
      filter !== 'all' && withCases.some((x) => x.id === filter) ? filter : 'all'
    const indicators = activeFilter === 'all' ? enabled : [activeFilter]

    const rows = computeUrgency(
      visible.map((f) => ({
        code: f.code,
        outOfZone: f.outOfZone,
        daysSinceNotice: f.daysSinceNotice
      })),
      indicators,
      state.settings.urgency
    )

    const allCount = computeUrgency(
      visible.map((f) => ({ code: f.code, outOfZone: f.outOfZone, daysSinceNotice: null })),
      enabled,
      state.settings.urgency
    ).length

    return {
      rows,
      filters: [
        { id: 'all', label: 'Todos', count: allCount },
        ...withCases.map((x) => ({ id: x.id, label: INDICATOR_LABELS[x.id].short, count: x.count }))
      ],
      filter: activeFilter,
      scope: effectiveScope,
      hasArea,
      scopeCodes: effectiveScope === 'area' && hasArea ? (area as string[]) : 'all',
      indicators
    }
  }, [state, scope, filter])
}
