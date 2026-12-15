import type { ReactNode, Ref } from 'react'
import { cx } from '@renderer/lib/cx'
import styles from './GlassBubble.module.css'

/**
 * Círculo de vidrio (plan §9.4, §9.8). Solo se ve bien con luz o imagen detrás (plan §9.2).
 * Con `onActivate` es un botón: clic, tap, Enter o Espacio.
 */
type Props = {
  children: ReactNode
  onActivate?: () => void
  /** "Respira": escala 1 → 1,015 en 4 s (se apaga con Reducir efectos). */
  breathing?: boolean
  ariaLabel?: string
  autoFocus?: boolean
  className?: string
  ref?: Ref<HTMLButtonElement>
}

export function GlassBubble({
  children,
  onActivate,
  breathing,
  ariaLabel,
  autoFocus,
  className,
  ref
}: Props): React.JSX.Element {
  const cls = cx(
    styles.bubble,
    breathing && styles.breathing,
    onActivate && styles.interactive,
    className
  )
  if (!onActivate) return <div className={cls}>{children}</div>
  return (
    <button
      ref={ref}
      type="button"
      className={cls}
      onClick={onActivate}
      aria-label={ariaLabel}
      autoFocus={autoFocus}
    >
      {children}
    </button>
  )
}
