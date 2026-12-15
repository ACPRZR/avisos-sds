import { cx } from '@renderer/lib/cx'
import { useToasts } from '@renderer/store/toast-store'
import styles from './Toaster.module.css'

/** Zona de avisos breves (Toast, plan §9.8). Se anuncian a lectores de pantalla. */
export function Toaster(): React.JSX.Element {
  const toasts = useToasts((s) => s.toasts)
  return (
    <div className={styles.region} role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={cx(styles.toast, styles[t.tone])}>
          {t.message}
        </div>
      ))}
    </div>
  )
}
