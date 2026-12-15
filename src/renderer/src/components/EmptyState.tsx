import type { ReactNode } from 'react'
import { cx } from '@renderer/lib/cx'
import styles from './EmptyState.module.css'

/** Estado vacío: título en display, explicación y, si aplica, la acción que resuelve (plan §9.8). */
type Props = {
  title: string
  description?: ReactNode
  action?: ReactNode
  /** Arriba del título: un icono, un anillo… */
  visual?: ReactNode
  tone?: 'neutral' | 'calm'
}

export function EmptyState({
  title,
  description,
  action,
  visual,
  tone = 'neutral'
}: Props): React.JSX.Element {
  return (
    <section className={cx(styles.empty, styles[tone])}>
      {visual}
      <h1 className={styles.title}>{title}</h1>
      {description && <p className={styles.description}>{description}</p>}
      {action && <div className={styles.action}>{action}</div>}
    </section>
  )
}
