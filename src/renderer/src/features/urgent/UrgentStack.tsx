import { useEffect, useState, type CSSProperties } from 'react'
import { INDICATOR_LABELS } from '@shared/domain/indicator-ids'
import type { UrgencyRow } from '@shared/domain/urgency'
import { cx } from '@renderer/lib/cx'
import styles from './UrgentStack.module.css'

/**
 * Pila diagonal 3D de códigos (T040, plan §9.6). Cada código tiene una posición `k`
 * (0 = adelante) y el CSS lo ubica: más lejos = más arriba a la derecha, más al fondo y más
 * apagado (y un poco desenfocado, como las líneas que no suenan en una letra de canción).
 * Solo se montan ~13 posiciones. Las transiciones son interrumpibles.
 */

const BEFORE = 2
const AFTER = 11
/** Al entrar, los códigos parten 8 posiciones más al fondo. */
const ENTRY_OFFSET = 8

type Props = {
  rows: UrgencyRow[]
  index: number
  /** Se abre el Foco de ese código (el elemento sirve de origen para el viaje al centro). */
  onOpen: (code: string, el: HTMLElement) => void
  /** El Foco está abierto: la pila retrocede y se apaga. */
  dimmed: boolean
  entering: boolean
  onEntered: () => void
}

export function UrgentStack({
  rows,
  index,
  onOpen,
  dimmed,
  entering,
  onEntered
}: Props): React.JSX.Element {
  const [settled, setSettled] = useState(!entering)

  // Entrada (T043a): primer cuadro al fondo e invisibles; el siguiente, a su lugar con retraso escalonado.
  useEffect(() => {
    if (!entering) return
    let second = 0
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        setSettled(true)
        onEntered()
      })
    })
    return () => {
      cancelAnimationFrame(first)
      cancelAnimationFrame(second)
    }
  }, [entering, onEntered])

  const start = Math.max(0, index - BEFORE)
  const end = Math.min(rows.length, index + AFTER + 1)
  const current = rows[index]

  return (
    <div className={cx(styles.stage, dimmed && styles.dimmed)}>
      <div
        role="listbox"
        tabIndex={0}
        aria-label="Casos urgentes, de más a menos urgente"
        aria-activedescendant={current ? `fcp-${current.code}` : undefined}
        className={styles.stack}
      >
        {rows.slice(start, end).map((row, j) => {
          const i = start + j
          const k = i - index
          const position = settled ? k : k + ENTRY_OFFSET
          const out = row.indicatorsOut.map((id) => INDICATOR_LABELS[id].label).join(', ')
          return (
            <div
              key={row.code}
              id={`fcp-${row.code}`}
              role="option"
              aria-selected={k === 0}
              aria-label={`${row.code}, urgencia ${Math.round(row.score * 100)} %, ${row.indicatorsOut.length} ${row.indicatorsOut.length === 1 ? 'indicador' : 'indicadores'} fuera de zona: ${out}`}
              className={cx(styles.item, k < 0 && styles.passed, !settled && styles.waiting)}
              style={{ '--k': position, '--d': Math.max(0, k) } as CSSProperties}
              onClick={(e) => onOpen(row.code, e.currentTarget)}
            >
              <span
                className={cx('urgent-code', k === 0 && 'is-live', styles.code)}
                style={{ '--i': row.intensity } as CSSProperties}
              >
                {row.code}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
