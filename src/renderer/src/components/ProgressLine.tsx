import styles from './ProgressLine.module.css'

/** Línea de progreso roja (plan §9.6). `value` de 0 a 1; se anima con la misma curva que la pila. */
type Props = { value: number; label: string; tone?: 'urgent' | 'neutral' }

export function ProgressLine({ value, label, tone = 'urgent' }: Props): React.JSX.Element {
  const v = Math.min(1, Math.max(0, value))
  return (
    <div
      className={styles.track}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v * 100)}
    >
      <div className={`${styles.fill} ${styles[tone]}`} style={{ transform: `scaleX(${v})` }} />
    </div>
  )
}
