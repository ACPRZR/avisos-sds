import type { Delay } from '@shared/domain/focus'
import type { IndicatorId } from '@shared/domain/types'

/**
 * Columnas del detalle por indicador (spec §6.2). `key` es la clave en `extra` del snapshot.
 * `width` es FIJO y el mismo para todas las filas: así el encabezado y las filas quedan alineados
 * aunque un texto sea largo (se recorta con "…" y se ve completo al pasar el mouse).
 */
export type DetailColumn = { key: string; label: string; width: string; numeric?: boolean }

const LETTERS: DetailColumn[] = [
  { key: 'accountName', label: 'Cuenta', width: '12rem' },
  { key: 'letterId', label: 'ID carta', width: '8.5rem' },
  { key: 'letterStatus', label: 'Estatus', width: '10rem' },
  { key: 'communicationType', label: 'Tipo', width: '16rem' },
  { key: 'iblStatus', label: 'IBL', width: '7.5rem' },
  { key: 'dueDate', label: 'Vencimiento', width: '7.5rem' },
  { key: 'daysLate', label: 'Días atraso', width: '6rem', numeric: true }
]

const UPDATES: DetailColumn[] = [
  { key: 'name', label: 'Nombre', width: '12rem' },
  { key: 'sponsorshipStatus', label: 'Estado', width: '9rem' },
  { key: 'age', label: 'Edad', width: '4.5rem', numeric: true },
  { key: 'lastReviewDate', label: 'Última revisión', width: '8rem' },
  { key: 'reviewStatus', label: 'Estatus revisión', width: '10rem' },
  { key: 'monthsLate', label: 'Meses atraso', width: '6.5rem', numeric: true },
  { key: 'level', label: 'Nivel', width: '6rem' }
]

export const DETAIL_COLUMNS: Record<IndicatorId, DetailColumn[]> = {
  no_escriben: [
    { key: 'name', label: 'Nombre', width: '12rem' },
    { key: 'status', label: 'Estado', width: '9rem' },
    { key: 'monthsWithoutWriting', label: 'Meses sin escribir', width: '6.5rem', numeric: true },
    { key: 'relationalPending', label: 'Relacional pend.', width: '9rem' },
    { key: 'presentationPending', label: 'Presentación pend.', width: '9rem' }
  ],
  cartas_relacionales: LETTERS,
  cartas_presentacion: LETTERS,
  act_patrocinados: UPDATES,
  act_no_patrocinados: UPDATES,
  regalos: [
    { key: 'giftId', label: 'ID regalo', width: '8.5rem' },
    { key: 'recordType', label: 'Tipo de registro', width: '10rem' },
    { key: 'giftType', label: 'Tipo', width: '9rem' },
    { key: 'giftSubType', label: 'Subtipo', width: '10rem' },
    { key: 'giftStatus', label: 'Estatus', width: '9rem' },
    { key: 'amount', label: 'Monto', width: '7rem', numeric: true },
    { key: 'daysOpen', label: 'Días abierto', width: '6.5rem', numeric: true }
  ]
}

/** "35 meses", "210 días". */
export function formatDelay(delay: Delay | null): string {
  if (!delay) return '—'
  const n = delay.value
  if (delay.unit === 'months') return `${n} ${n === 1 ? 'mes' : 'meses'}`
  return `${n} ${n === 1 ? 'día' : 'días'}`
}
