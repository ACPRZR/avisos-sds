import type { ReactNode } from 'react'
import styles from './TitleStrip.module.css'

/** Franja superior para arrastrar la ventana (la barra nativa está oculta). Deja libre la zona de los botones de Windows. */
export function TitleStrip({ children }: { children?: ReactNode }): React.JSX.Element {
  return <div className={styles.strip}>{children}</div>
}
