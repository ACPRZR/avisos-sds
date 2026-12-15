import type { CSSProperties, ReactNode } from 'react'
import { cx } from '@renderer/lib/cx'
import styles from './Ring.module.css'

/** Anillo SVG para avance, urgencia y porcentajes (plan §9.8). `value` de 0 a 1. */
type Props = {
  value: number
  label: string
  tone?: 'urgent' | 'calm' | 'neutral'
  /** Tamaño CSS; por defecto el anillo de "sin casos" (240 px). */
  size?: string
  /** Grosor en unidades del dibujo (el anillo mide 100). */
  thickness?: number
  children?: ReactNode
}

export function Ring({
  value,
  label,
  tone = 'neutral',
  size = 'var(--ring-calm)',
  thickness = 2,
  children
}: Props): React.JSX.Element {
  const v = Math.min(1, Math.max(0, value))
  const r = 50 - thickness / 2
  return (
    <div
      className={styles.ring}
      style={{ '--ring-size': size } as CSSProperties}
      role="img"
      aria-label={label}
    >
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle className={styles.track} cx="50" cy="50" r={r} strokeWidth={thickness} />
        <circle
          className={cx(styles.value, styles[tone])}
          cx="50"
          cy="50"
          r={r}
          strokeWidth={thickness}
          pathLength={100}
          strokeDasharray={`${v * 100} 100`}
          transform="rotate(-90 50 50)"
        />
      </svg>
      {children && <div className={styles.center}>{children}</div>}
    </div>
  )
}
