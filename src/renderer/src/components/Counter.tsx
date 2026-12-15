import { pad2 } from '@renderer/lib/format'
import styles from './Counter.module.css'

/** Contador "03 / 12" (plan §9.6). `index` empieza en 0. */
type Props = { index: number; total: number }

export function Counter({ index, total }: Props): React.JSX.Element {
  const current = total === 0 ? 0 : index + 1
  return (
    <span className={styles.counter} aria-label={`${current} de ${total}`}>
      {pad2(current)} / {pad2(total)}
    </span>
  )
}
