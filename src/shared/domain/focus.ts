import { INDICATOR_IDS } from './indicator-ids'
import { participantRoster } from './participant'
import type { IndicatorId, Pending, Snapshot } from './types'

/**
 * Datos del Foco de una FCP (T043d, spec US10 y §6.2). Función pura sobre el snapshot:
 * - un pétalo por indicador fuera de zona: casos, peor atraso y porción del área;
 * - detalle por indicador ordenado por atraso, con "También en" (cruce por participante);
 * - cuántos participantes están fuera de zona en 2 o más indicadores.
 */

export type Delay = NonNullable<Pending['delay']>

export type FocusPetal = {
  id: IndicatorId
  outOfZone: number
  /** El mayor atraso de sus casos (p. ej. 35 meses). */
  worst: Delay | null
  /** Porción del problema de ese indicador en el área (0–1). */
  areaShare: number
  /** Casos sin ID (nivel FCP, p. ej. Project Gifts). */
  fcpLevel: number
  severe: number
}

export type FocusRow = {
  participantId: string | null
  delay: Delay | null
  severe: boolean
  extra: Record<string, string>
  /** Otros indicadores donde el mismo participante está fuera de zona. */
  alsoIn: IndicatorId[]
}

export type FocusFcp = {
  code: string
  pf: string
  sds: string
  zona: string
  managerPf: string
}

export type FocusData = {
  fcp: FocusFcp
  petals: FocusPetal[]
  totalOutOfZone: number
  /** Participantes fuera de zona en 2+ indicadores. */
  multiIndicatorParticipants: number
  details: Partial<Record<IndicatorId, FocusRow[]>>
  /** ID de los participantes de la FCP en el reporte (en zona o no): para la vista por participante. */
  roster: string[]
}

/** Ámbito de comparación para la "porción del área": códigos de FCP o todas. */
export type FocusScope = readonly string[] | 'all'

function delayValue(d: Delay | null | undefined): number {
  if (!d) return -Infinity
  // Meses y días se comparan dentro de un mismo indicador (siempre la misma unidad).
  return d.value
}

export function buildFocus(
  snapshot: Pick<Snapshot, 'fcps' | 'pendings'>,
  code: string,
  scope: FocusScope = 'all'
): FocusData | null {
  const wanted = code.toUpperCase()
  const inScope = scope === 'all' ? null : new Set(scope.map((c) => c.toUpperCase()))

  const areaTotals = new Map<IndicatorId, number>()
  const mine: Pending[] = []
  for (const p of snapshot.pendings) {
    if (!p.outOfZone) continue
    if (p.fcpCode === wanted) mine.push(p)
    if (inScope === null || inScope.has(p.fcpCode) || p.fcpCode === wanted) {
      areaTotals.set(p.indicatorId, (areaTotals.get(p.indicatorId) ?? 0) + 1)
    }
  }

  const master = snapshot.fcps.find((f) => f.code === wanted)
  if (!master && mine.length === 0) return null

  // Cruce por participante: en qué indicadores está fuera de zona cada uno.
  const byParticipant = new Map<string, Set<IndicatorId>>()
  for (const p of mine) {
    if (!p.participantId) continue
    const set = byParticipant.get(p.participantId) ?? new Set<IndicatorId>()
    set.add(p.indicatorId)
    byParticipant.set(p.participantId, set)
  }

  const petals: FocusPetal[] = []
  const details: Partial<Record<IndicatorId, FocusRow[]>> = {}
  for (const id of INDICATOR_IDS) {
    const rows = mine.filter((p) => p.indicatorId === id)
    if (rows.length === 0) continue
    const sorted = [...rows].sort((a, b) => delayValue(b.delay) - delayValue(a.delay))
    petals.push({
      id,
      outOfZone: rows.length,
      worst: sorted[0].delay ?? null,
      areaShare: rows.length / (areaTotals.get(id) ?? rows.length),
      fcpLevel: rows.filter((p) => p.participantId === null).length,
      severe: rows.filter((p) => p.severe).length
    })
    details[id] = sorted.map((p) => ({
      participantId: p.participantId,
      delay: p.delay ?? null,
      severe: p.severe === true,
      extra: p.extra ?? {},
      alsoIn: p.participantId
        ? [...(byParticipant.get(p.participantId) ?? [])].filter((other) => other !== id)
        : []
    }))
  }

  return {
    fcp: {
      code: wanted,
      pf: master?.pf ?? '',
      sds: master?.sds ?? '',
      zona: master?.zona ?? '',
      managerPf: master?.managerPf ?? ''
    },
    petals,
    totalOutOfZone: mine.length,
    multiIndicatorParticipants: [...byParticipant.values()].filter((s) => s.size >= 2).length,
    details,
    roster: participantRoster(snapshot.pendings, wanted)
  }
}

/** Búsqueda global (Ctrl+K, FR-027): participantes cuyo ID empieza con el texto. */
export function findParticipants(
  snapshot: Pick<Snapshot, 'pendings'>,
  query: string,
  limit = 8
): { participantId: string; fcpCode: string; indicators: IndicatorId[] }[] {
  const q = query.trim().toUpperCase()
  if (q.length < 3) return []
  const found = new Map<
    string,
    { participantId: string; fcpCode: string; indicators: Set<IndicatorId> }
  >()
  for (const p of snapshot.pendings) {
    if (!p.outOfZone || !p.participantId || !p.participantId.toUpperCase().startsWith(q)) continue
    const entry = found.get(p.participantId) ?? {
      participantId: p.participantId,
      fcpCode: p.fcpCode,
      indicators: new Set<IndicatorId>()
    }
    entry.indicators.add(p.indicatorId)
    found.set(p.participantId, entry)
    if (found.size >= limit && !found.has(p.participantId)) break
  }
  return [...found.values()].slice(0, limit).map((e) => ({ ...e, indicators: [...e.indicators] }))
}
