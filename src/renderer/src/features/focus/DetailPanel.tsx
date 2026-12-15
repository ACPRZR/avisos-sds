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

/**
 * Nivel 2 del Foco (T043h): el detalle de un indicador en un panel de vidrio, ordenado por atraso,
 * con "También en" (cruce por participante), selección, copiar ID y "Agregar al aviso".
 * Lista virtualizada: solo se dibujan las filas visibles.
 */

const ROW_HEIGHT = 44
const OVERSCAN = 6
const VIEW_ROWS = 14

type Props = {
  code: string
  petal: FocusPetal
  rows: FocusRow[]
  onClose: () => void
  /** Abre "Enviar aviso" con estos participantes incluidos en el mensaje. */
  onAddToNotice: (ids: string[]) => void
}

export function DetailPanel({
  code,
  petal,
  rows,
  onClose,
  onAddToNotice
}: Props): React.JSX.Element {
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [scrollTop, setScrollTop] = useState(0)
  const columns = DETAIL_COLUMNS[petal.id]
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
    '--cols': `var(--space-5) 7.5rem repeat(${columns.length}, minmax(5rem, 1fr)) 9rem`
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

      <div className={styles.table} style={gridStyle} role="table" aria-rowcount={rows.length + 1}>
        <div className={styles.thead} role="row">
          <span role="columnheader" aria-label="Seleccionar" />
          <span role="columnheader">ID</span>
          {columns.map((c) => (
            <span key={c.key} role="columnheader">
              {c.label}
            </span>
          ))}
          <span role="columnheader">También en</span>
        </div>
        <div
          className={styles.tbody}
          style={{ height: `calc(${VIEW_ROWS} * ${ROW_HEIGHT}px)` }}
          onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
          role="rowgroup"
        >
          <div style={{ height: rows.length * ROW_HEIGHT, position: 'relative' }}>
            {rows.slice(start, end).map((row, j) => {
              const i = start + j
              const id = row.participantId
              return (
                <div
                  key={`${id ?? 'fcp'}-${i}`}
                  className={styles.tr}
                  role="row"
                  aria-rowindex={i + 2}
                  style={{ transform: `translateY(${i * ROW_HEIGHT}px)`, height: ROW_HEIGHT }}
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
                    {id ?? 'Project Gift'}
                  </span>
                  {columns.map((c) => (
                    <span key={c.key} role="cell" className={c.numeric ? styles.num : undefined}>
                      {row.extra[c.key] ?? '—'}
                    </span>
                  ))}
                  <span role="cell" className={styles.also}>
                    {row.alsoIn.map((other) => (
                      <span key={other} className={styles.alsoChip}>
                        {INDICATOR_LABELS[other].short}
                      </span>
                    ))}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}
