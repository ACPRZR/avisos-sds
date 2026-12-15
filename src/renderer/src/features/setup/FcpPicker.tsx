import { useMemo, useState } from 'react'
import type { FcpDirectoryEntry } from '@shared/domain/types'
import { normalizeText } from '@shared/domain/normalize'
import { PillButton } from '@renderer/components/PillButton'
import styles from './FcpPicker.module.css'

/**
 * Buscador de FCP con selección múltiple para "Mi área" (T025).
 * Los atajos por SDS, PF y Zona llegan en la Fase 3, cuando el reporte traiga `Lista (no borrar)`.
 */
type Props = {
  options: FcpDirectoryEntry[]
  value: string[]
  onChange: (codes: string[]) => void
}

export function FcpPicker({ options, value, onChange }: Props): React.JSX.Element {
  const [query, setQuery] = useState('')
  const selected = useMemo(() => new Set(value), [value])
  const visible = useMemo(() => {
    const q = normalizeText(query)
    if (!q) return options
    return options.filter((o) => normalizeText(`${o.code} ${o.name}`).includes(q))
  }, [options, query])

  const toggle = (code: string): void => {
    const next = new Set(selected)
    if (next.has(code)) next.delete(code)
    else next.add(code)
    onChange([...next])
  }

  return (
    <div className={styles.picker}>
      <input
        className={styles.search}
        type="search"
        placeholder="Buscar por código o nombre"
        aria-label="Buscar FCP"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className={styles.tools}>
        <span>
          {value.length} de {options.length} elegidas
        </span>
        <PillButton
          onClick={() => onChange([...new Set([...value, ...visible.map((o) => o.code)])])}
        >
          Marcar las visibles
        </PillButton>
        <PillButton onClick={() => onChange([])}>Quitar todas</PillButton>
      </div>
      <ul className={styles.list}>
        {visible.map((o) => (
          <li key={o.code}>
            <label className={styles.row}>
              <input
                type="checkbox"
                checked={selected.has(o.code)}
                onChange={() => toggle(o.code)}
              />
              <span className={styles.code}>{o.code}</span>
              {o.name && <span className={styles.name}>{o.name}</span>}
            </label>
          </li>
        ))}
      </ul>
    </div>
  )
}
