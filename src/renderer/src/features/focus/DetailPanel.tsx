import { useMemo, useState, type CSSProperties } from 'react'
import { Copy, Plus, X } from 'lucide-react'
import { INDICATOR_LABELS } from '@shared/domain/indicator-ids'
import type { FocusPetal, FocusRow } from '@shared/domain/focus'
import { CircleButton } from '@renderer/components/CircleButton'
import { PillButton } from '@renderer/components/PillButton'
import { formatNumber } from '@renderer/lib/format'
import { toast } from '@renderer/store/toast-store'
import { DETAIL_COLUMNS, formatDelay } from './detail-columns'
import styles from './Focus.module.css'
import pv from './Participant.module.css'

/**
 * Nivel 2 del Foco (T043h): el detalle de un indicador en un panel de vidrio, ordenado por atraso,
 * con "También en" (cruce por participante), selección, copiar ID y "Agregar al aviso".
 * Lista virtualizada: solo se dibujan las filas visibles.
 */

const ROW_HEIGHT = 44
const OVERSCAN = 6
/** Filas visibles como máximo en el panel (se dibujan unas pocas más arriba y abajo). */
const VIEW_ROWS = 24
/** Etiquetas de "También en" a la vista; el resto va en "+N". */
const MAX_ALSO = 2

type Props = {
  code: string
  petal: FocusPetal
  rows: FocusRow[]
  onClose: () => void
  /** Abre "Enviar aviso" con estos participantes incluidos en el mensaje. */
  onAddToNotice: (ids: string[]) => void
  /** Abre la vista por participante (FR-120, atajo desde el detalle). */
  onOpenParticipant?: (participantId: string) => void
}

export function DetailPanel({
  code,
  petal,
  rows,
  onClose,
  onAddToNotice,
  onOpenParticipant
}: Props): React.JSX.Element {
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [scrollTop, setScrollTop] = useState(0)
  // Solo las columnas que traen datos: p. ej. "Cuenta" no existe si el reporte vino de la base.
  const columns = useMemo(
    () => DETAIL_COLUMNS[petal.id].filter((c) => rows.some((r) => r.extra[c.key])),
    [petal.id, rows]
  )
  const label = INDICATOR_LABELS[petal.id].label

  const ids = useMemo(
    () => rows.map((r) => r.participantId).filter((x): x is string => !!x),
    [rows]
  )
  const start = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN)
  const end = Math.min(rows.length, start + VIEW_ROWS + OVERSCAN * 2)

  const toggle = (id: string): void => {
    const next = new Set(selected)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSelected(next)
  }

  const copy = async (): Promise<void> => {
    const list = selected.size > 0 ? [...selected] : ids
    await navigator.clipboard.writeText(list.join('\n'))
    toast(`${list.length} ID copiados`)
  }

  const gridStyle = {
    '--cols': `var(--space-5) 8.5rem ${columns.map((c) => c.width).join(' ')} 16rem`
  } as CSSProperties

  return (
    <section className={styles.detail} aria-label={`Detalle de ${label} en ${code}`}>
      <header className={styles.detailHeader}>
        <div>
          <p className={styles.chipLabel}>{code}</p>
          <h2 className={styles.detailTitle}>{label}</h2>
          <p className={styles.chipValue}>
            {formatNumber(petal.outOfZone)} fuera de zona · peor atraso {formatDelay(petal.worst)}
          </p>
        </div>
        <div className={styles.detailActions}>
          <PillButton
            icon={<Copy size={16} />}
            onClick={() => void copy()}
            disabled={ids.length === 0}
          >
            Copiar ID{selected.size > 0 ? ` (${selected.size})` : ''}
          </PillButton>
          <PillButton
            icon={<Plus size={16} />}
            disabled={selected.size === 0}
            onClick={() => onAddToNotice([...selected])}
          >
            Agregar al aviso
          </PillButton>
          <CircleButton label="Volver (Esc)" icon={<X size={18} />} onClick={onClose} />
        </div>
      </header>

      {/* Un solo contenedor con scroll en ambos ejes: encabezado (fijo arriba) y filas se mueven juntos. */}
      <div
        className={styles.table}
        style={gridStyle}
        role="table"
        aria-rowcount={rows.length + 1}
        onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
      >
        <div className={styles.thead} role="row">
          <span role="columnheader" aria-label="Seleccionar" />
          <span role="columnheader">ID</span>
          {columns.map((c) => (
            <span
              key={c.key}
              role="columnheader"
              title={c.label}
              className={c.numeric ? styles.num : undefined}
            >
              {c.label}
            </span>
          ))}
          <span role="columnheader">También en</span>
        </div>
        <div
          role="rowgroup"
          style={{
            paddingTop: start * ROW_HEIGHT,
            paddingBottom: (rows.length - end) * ROW_HEIGHT
          }}
        >
          {rows.slice(start, end).map((row, j) => {
            const i = start + j
            const id = row.participantId
            const extraAlso = row.alsoIn.length - MAX_ALSO
            return (
              <div
                key={`${id ?? 'fcp'}-${i}`}
                className={styles.tr}
                role="row"
                aria-rowindex={i + 2}
                style={{ height: ROW_HEIGHT }}
              >
                <span role="cell">
                  {id && (
                    <input
                      type="checkbox"
                      aria-label={`Seleccionar ${id}`}
                      checked={selected.has(id)}
                      onChange={() => toggle(id)}
                    />
                  )}
                </span>
                <span role="cell" className={styles.mono}>
                  {id && onOpenParticipant ? (
                    <button
                      type="button"
                      className={pv.idLink}
                      title={`Ver la vista de ${id}`}
                      onClick={() => onOpenParticipant(id)}
                    >
                      {id}
                    </button>
                  ) : (
                    (id ?? 'Project Gift')
                  )}
                </span>
                {columns.map((c) => {
                  const value = row.extra[c.key] ?? '—'
                  return (
                    <span
                      key={c.key}
                      role="cell"
                      title={value}
                      className={c.numeric ? styles.num : undefined}
                    >
                      {value}
                    </span>
                  )
                })}
                <span
                  role="cell"
                  className={styles.also}
                  title={row.alsoIn.map((o) => INDICATOR_LABELS[o].label).join(', ')}
                >
                  {row.alsoIn.slice(0, MAX_ALSO).map((other) => (
                    <span key={other} className={styles.alsoChip}>
                      {INDICATOR_LABELS[other].short}
                    </span>
                  ))}
                  {extraAlso > 0 && <span className={styles.alsoChip}>+{extraAlso}</span>}
                </span>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
