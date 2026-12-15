import type { IndicatorId, Settings } from './types'

/**
 * Puntaje de urgencia (spec §7, T036). Se calcula sobre el CONJUNTO VISIBLE (Mi área o Todas,
 * con el filtro activo): el rojo compara a cada FCP contra las demás que ve esa persona.
 *
 *  A (amplitud)  = indicadores fuera de zona ÷ indicadores activos
 *  porción       = casos de la FCP en un indicador ÷ casos de ese indicador en el conjunto
 *  V (volumen)   = suma de sus porciones ÷ la mayor suma del conjunto  → todos los indicadores pesan igual
 *  U (puntaje)   = (wA·A + wV·V) / (wA + wV)                           → siempre entre 0 y 1
 *  intensidad    = U normalizado: mayor U = 1, menor U con casos = minIntensity (0,3)
 * Orden: U ↓ → total de casos ↓ → días sin aviso ↓ (sin aviso primero) → código.
 */

export type UrgencyInput = {
  code: string
  outOfZone: Partial<Record<IndicatorId, number>>
  /** null = nunca recibió aviso: va antes que cualquiera con aviso. */
  daysSinceNotice: number | null
}

export type UrgencyRow = {
  code: string
  breadth: number
  volume: number
  score: number
  intensity: number
  total: number
  indicatorsOut: IndicatorId[]
}

export type UrgencyWeights = Settings['urgency']

export function computeUrgency(
  fcps: readonly UrgencyInput[],
  indicators: readonly IndicatorId[],
  weights: UrgencyWeights
): UrgencyRow[] {
  if (indicators.length === 0) return []

  const totals = new Map<IndicatorId, number>()
  for (const f of fcps) {
    for (const id of indicators) totals.set(id, (totals.get(id) ?? 0) + (f.outOfZone[id] ?? 0))
  }

  const partial = fcps.map((f) => {
    const indicatorsOut = indicators.filter((id) => (f.outOfZone[id] ?? 0) > 0)
    const shares = indicatorsOut.reduce(
      (sum, id) => sum + (f.outOfZone[id] ?? 0) / (totals.get(id) ?? 1),
      0
    )
    const total = indicatorsOut.reduce((sum, id) => sum + (f.outOfZone[id] ?? 0), 0)
    return { f, indicatorsOut, shares, total }
  })

  const maxShares = Math.max(0, ...partial.map((p) => p.shares))
  const weightSum = weights.weightBreadth + weights.weightVolume || 1

  const scored = partial
    .filter((p) => p.indicatorsOut.length > 0)
    .map((p) => {
      const breadth = p.indicatorsOut.length / indicators.length
      const volume = maxShares > 0 ? p.shares / maxShares : 0
      const score = (weights.weightBreadth * breadth + weights.weightVolume * volume) / weightSum
      return { p, breadth, volume, score }
    })
    .filter((s) => s.score > 0)

  const scores = scored.map((s) => s.score)
  const max = Math.max(...scores)
  const min = Math.min(...scores)
  const minI = weights.minIntensity

  const rows: (UrgencyRow & { daysSinceNotice: number | null })[] = scored.map((s) => ({
    code: s.p.f.code,
    breadth: s.breadth,
    volume: s.volume,
    score: s.score,
    intensity: max === min ? 1 : minI + ((1 - minI) * (s.score - min)) / (max - min),
    total: s.p.total,
    indicatorsOut: s.p.indicatorsOut,
    daysSinceNotice: s.p.f.daysSinceNotice
  }))

  rows.sort(
    (a, b) =>
      b.score - a.score ||
      b.total - a.total ||
      (b.daysSinceNotice ?? Infinity) - (a.daysSinceNotice ?? Infinity) ||
      a.code.localeCompare(b.code)
  )
  return rows.map((r) => ({
    code: r.code,
    breadth: r.breadth,
    volume: r.volume,
    score: r.score,
    intensity: r.intensity,
    total: r.total,
    indicatorsOut: r.indicatorsOut
  }))
}
