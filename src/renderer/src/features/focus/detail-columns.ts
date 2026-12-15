import type { Delay } from '@shared/domain/focus'
import type { IndicatorId } from '@shared/domain/types'

/** Columnas del detalle por indicador (spec §6.2). `key` es la clave en `extra` del snapshot. */
export type DetailColumn = { key: string; label: string; numeric?: boolean }

const LETTERS: DetailColumn[] = [
  { key: 'accountName', label: 'Cuenta' },
  { key: 'letterId', label: 'ID carta' },
  { key: 'letterStatus', label: 'Estatus' },
  { key: 'communicationType', label: 'Tipo' },
  { key: 'iblStatus', label: 'IBL' },
  { key: 'dueDate', label: 'Vencimiento' },
  { key: 'daysLate', label: 'Días atraso', numeric: true }
]

const UPDATES: DetailColumn[] = [
  { key: 'name', label: 'Nombre' },
  { key: 'sponsorshipStatus', label: 'Estado' },
  { key: 'age', label: 'Edad', numeric: true },
  { key: 'lastReviewDate', label: 'Última revisión' },
  { key: 'reviewStatus', label: 'Estatus revisión' },
  { key: 'monthsLate', label: 'Meses atraso', numeric: true },
  { key: 'level', label: 'Nivel' }
]

export const DETAIL_COLUMNS: Record<IndicatorId, DetailColumn[]> = {
  no_escriben: [
    { key: 'name', label: 'Nombre' },
    { key: 'status', label: 'Estado' },
    { key: 'monthsWithoutWriting', label: 'Meses sin escribir', numeric: true },
    { key: 'relationalPending', label: 'Relacional pend.' },
    { key: 'presentationPending', label: 'Presentación pend.' }
  ],
  cartas_relacionales: LETTERS,
  cartas_presentacion: LETTERS,
  act_patrocinados: UPDATES,
  act_no_patrocinados: UPDATES,
  regalos: [
    { key: 'giftId', label: 'ID regalo' },
    { key: 'recordType', label: 'Tipo de registro' },
    { key: 'giftType', label: 'Tipo' },
    { key: 'giftSubType', label: 'Subtipo' },
    { key: 'giftStatus', label: 'Estatus' },
    { key: 'amount', label: 'Monto', numeric: true },
    { key: 'daysOpen', label: 'Días abierto', numeric: true }
  ]
}

/** "35 meses", "210 días". */
export function formatDelay(delay: Delay | null): string {
  if (!delay) return '—'
  const n = delay.value
  if (delay.unit === 'months') return `${n} ${n === 1 ? 'mes' : 'meses'}`
  return `${n} ${n === 1 ? 'día' : 'días'}`
}
