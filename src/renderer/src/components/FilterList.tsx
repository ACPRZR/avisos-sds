import { useRef, type KeyboardEvent } from 'react'
import { cx } from '@renderer/lib/cx'
import styles from './FilterList.module.css'

/** Lista de filtros estilo índice con círculos ●/○ (plan §9.6). Grupo de radio: ↑ ↓ cambian el filtro. */
export type FilterItem = { id: string; label: string; count?: number }

type Props = {
  items: FilterItem[]
  value: string
  onChange: (id: string) => void
  label: string
}

export function FilterList({ items, value, onChange, label }: Props): React.JSX.Element {
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  const onKeyDown = (e: KeyboardEvent, index: number): void => {
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const next = (index + step + items.length) % items.length
    onChange(items[next].id)
    refs.current[next]?.focus()
  }

  return (
    <div role="radiogroup" aria-label={label} className={styles.list}>
      {items.map((item, i) => {
        const active = item.id === value
        return (
          <button
            key={item.id}
            ref={(el) => {
              refs.current[i] = el
            }}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            className={cx(styles.item, active && styles.active)}
            onClick={() => onChange(item.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
          >
            <span className={styles.dot} aria-hidden="true" />
            <span className={styles.label}>{item.label}</span>
            {item.count !== undefined && <span className={styles.count}>{item.count}</span>}
          </button>
        )
      })}
    </div>
  )
}
