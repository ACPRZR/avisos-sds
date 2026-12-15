import { useAppStore } from '@renderer/store/app-store'
import styles from './ReadOnlyBanner.module.css'

/** Aviso visible de solo lectura (T026, US6-5): la app es más antigua que la mínima del equipo. */
export function ReadOnlyBanner(): React.JSX.Element | null {
  const sync = useAppStore((s) => s.state?.sync)
  if (!sync?.readOnly) return null
  return (
    <div className={styles.banner} role="status">
      <strong>Solo lectura</strong> · Esta versión ({sync.appVersion}) es más antigua que la mínima
      del equipo ({sync.minAppVersion}). Puedes ver todo, pero no guardar cambios. Instala la
      versión nueva.
    </div>
  )
}
