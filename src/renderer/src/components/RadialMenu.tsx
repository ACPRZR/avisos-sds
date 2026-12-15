import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Menu, X } from 'lucide-react'
import { cx } from '@renderer/lib/cx'
import { CircleButton } from './CircleButton'
import styles from './RadialMenu.module.css'

/**
 * Menú radial (plan §9.7): círculos de vidrio que nacen del botón "≡" y se abren en abanico
 * hacia abajo y a la izquierda, con un fondo atenuado. Esc o clic afuera lo cierran.
 */
export type RadialItem = { id: string; label: string; icon: ReactNode; onSelect: () => void }

type Props = { items: RadialItem[]; label?: string }

/**
 * Abanico de 95° a 180° (0° = derecha, 90° = abajo): el botón está arriba a la derecha,
 * así que los círculos solo se abren hacia abajo y hacia la izquierda, sin salirse de la ventana.
 */
function angleOf(i: number, n: number): number {
  return n === 1 ? 135 : 95 + (85 * i) / (n - 1)
}

export function RadialMenu({ items, label = 'Menú' }: Props): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const firstRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    firstRef.current?.focus()
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const close = (): void => {
    setOpen(false)
    triggerRef.current?.focus()
  }

  return (
    <div className={cx(styles.root, open && styles.open)}>
      {open && <div className={styles.scrim} onClick={close} aria-hidden="true" />}
      <ul role="menu" aria-label={label} className={styles.menu} inert={!open}>
        {items.map((item, i) => (
          <li
            key={item.id}
            role="none"
            className={styles.item}
            style={{ '--a': `${angleOf(i, items.length)}deg`, '--n': i } as CSSProperties}
          >
            <button
              ref={i === 0 ? firstRef : undefined}
              type="button"
              role="menuitem"
              className={styles.petal}
              onClick={() => {
                close()
                item.onSelect()
              }}
            >
              {item.icon}
              <span className={styles.label}>{item.label}</span>
            </button>
          </li>
        ))}
      </ul>
      <CircleButton
        ref={triggerRef}
        className={styles.trigger}
        label={open ? 'Cerrar menú' : label}
        icon={open ? <X size={18} /> : <Menu size={18} />}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => (open ? close() : setOpen(true))}
      />
    </div>
  )
}
