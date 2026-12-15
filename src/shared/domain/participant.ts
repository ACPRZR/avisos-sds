import { INDICATOR_IDS } from './indicator-ids'
import type { IndicatorId, Pending, Snapshot } from './types'

/**
 * Vista por participante dentro del Foco (spec US10 escenarios 10–15, FR-120–FR-123). Puro.
 * - Lista de participantes de una FCP que aparecen en el reporte (en zona o fuera de zona).
 * - Búsqueda por los últimos dígitos del ID: el ID es siempre el código de la FCP + 5 dígitos.
 * - Estado del participante por indicador: atrasado, por vencer o al día.
 */

export type Delay = NonNullable<Pending['delay']>
export type ParticipantStatus = 'late' | 'due' | 'clear'

export type ParticipantIndicator = {
  id: IndicatorId
  status: ParticipantStatus
  /** Casos de ese indicador (cartas, regalos…); 0 si está al día. */
  count: number
  /** El mayor atraso entre sus casos (en zona puede ser negativo: días que faltan). */
  worst: Delay | null
  severe: boolean
}

export type ParticipantView = {
  participantId: string
  fcpCode: string
  indicators: ParticipantIndicator[]
  late: number
  due: number
  clear: number
  total: number
}

/** ID de los participantes de la FCP que aparecen en el reporte, ordenados. */
export function participantRoster(pendings: Pending[], fcpCode: string): string[] {
  const ids = new Set<string>()
  for (const p of pendings) if (p.fcpCode === fcpCode && p.participantId) ids.add(p.participantId)
  return [...ids].sort()
}

/**
 * Coincidencias mientras se escribe: si el texto trae letras (el ID completo o con prefijo), por
 * inicio; si son solo dígitos, por FINAL del ID ("703" → …00703).
 */
export function matchBySuffix(roster: string[], query: string, limit = 8): string[] {
  const q = query.trim().toUpperCase()
  if (!q) return []
  const matches = /[A-Z]/.test(q)
    ? roster.filter((id) => id.toUpperCase().startsWith(q))
    : roster.filter((id) => id.endsWith(q.replace(/\D/g, '')))
  return matches.slice(0, limit)
}

const delayValue = (d: Delay | null | undefined): number => (d ? d.value : -Infinity)

export function buildParticipantView(
  snapshot: Pick<Snapshot, 'pendings'>,
  fcpCode: string,
  participantId: string,
  enabled: readonly IndicatorId[] = INDICATOR_IDS
): ParticipantView | null {
  const mine = snapshot.pendings.filter(
    (p) => p.fcpCode === fcpCode && p.participantId === participantId
  )
  if (mine.length === 0) return null

  const has = (id: IndicatorId): boolean => mine.some((p) => p.indicatorId === id)
  // Un participante es patrocinado o no: se muestra solo la actualización que le corresponde.
  const hidden = new Set<IndicatorId>()
  if (has('act_patrocinados')) hidden.add('act_no_patrocinados')
  if (has('act_no_patrocinados')) hidden.add('act_patrocinados')

  const indicators: ParticipantIndicator[] = INDICATOR_IDS.filter(
    (id) => enabled.includes(id) && !hidden.has(id)
  ).map((id) => {
    const items = mine.filter((p) => p.indicatorId === id)
    const late = items.filter((p) => p.outOfZone)
    const counted = late.length > 0 ? late : items
    const worst = counted.reduce<Delay | null>(
      (w, p) => (delayValue(p.delay) > delayValue(w) ? (p.delay ?? null) : w),
      null
    )
    return {
      id,
      status: late.length > 0 ? 'late' : items.length > 0 ? 'due' : 'clear',
      count: counted.length,
      worst,
      severe: late.some((p) => p.severe)
    }
  })

  const count = (s: ParticipantStatus): number => indicators.filter((i) => i.status === s).length
  return {
    participantId,
    fcpCode,
    indicators,
    late: count('late'),
    due: count('due'),
    clear: count('clear'),
    total: indicators.length
  }
}
