import { useMemo, useState } from 'react'
import type { FcpDirectoryEntry } from '@shared/domain/types'
import { normalizeText } from '@shared/domain/normalize'
import { Pill } from '@renderer/components/Pill'
import { PillButton } from '@renderer/components/PillButton'
import styles from './FcpPicker.module.css'

/**
 * Buscador de FCP con selección múltiple para "Mi área" (T025, FR-100).
 * Filtro por zona (de la Lista del reporte): "Marcar las visibles" elige toda una zona en dos clics.
 * La búsqueda encuentra por código, PF, SDS o zona.
 */

const ALL = '__todas__'
type Props = {
  options: FcpDirectoryEntry[]
  value: string[]
  onChange: (codes: string[]) => void
}

export function FcpPicker({ options, value, onChange }: Props): React.JSX.Element {
  const [query, setQuery] = useState('')
  const [zone, setZone] = useState<string>(ALL)
  const selected = useMemo(() => new Set(value), [value])
  const zones = useMemo(
    () =>
      [...new Set(options.map((o) => o.zona ?? '').filter(Boolean))].sort((a, b) =>
        a.localeCompare(b)
      ),
    [options]
  )
  const visible = useMemo(() => {
    const q = normalizeText(query)
    return options.filter(
      (o) =>
        (zone === ALL || o.zona === zone) &&
        (!q ||
          normalizeText(
            `${o.code} ${o.name} ${o.pf ?? ''} ${o.sds ?? ''} ${o.zona ?? ''}`
          ).includes(q))
    )
  }, [options, query, zone])
  const pickedInZone = zone === ALL ? 0 : visible.filter((o) => selected.has(o.code)).length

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
        placeholder="Buscar por código, PF, SDS o zona"
        aria-label="Buscar FCP"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {zones.length > 1 && (
        <div className={styles.zones}>
          <Pill<string>
            label="Filtrar por zona"
            options={[
              { value: ALL, label: 'Todas' },
              ...zones.map((z) => ({ value: z, label: z }))
            ]}
            value={zone}
            onChange={setZone}
          />
        </div>
      )}
      <div className={styles.tools}>
        <span>
          {value.length} de {options.length} elegidas
          {zone !== ALL && ` · ${pickedInZone} de ${visible.length} en ${zone}`}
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
              {(o.name || o.pf || o.zona) && (
                <span className={styles.name}>
                  {o.name || [o.pf, o.zona].filter(Boolean).join(' · ')}
                </span>
              )}
            </label>
          </li>
        ))}
      </ul>
    </div>
  )
}
