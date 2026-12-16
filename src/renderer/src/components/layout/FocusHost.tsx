import type { ReactNode } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { cx } from '@renderer/lib/cx'
import { isFocusPath } from '@renderer/lib/focus-route'
import styles from './FocusHost.module.css'

/**
 * Contenedor de una pantalla con scroll que puede abrir el Foco encima (FR-030): FCP, Avance, Avisos.
 * La pantalla se desplaza en su propia capa; el Foco (ruta hija, <Outlet/>) se dibuja encima sin
 * moverse con el scroll. Mientras el Foco está abierto la pantalla queda atenuada e inactiva.
 */
export function FocusHost({ children }: { children: ReactNode }): React.JSX.Element {
  const focusOpen = isFocusPath(useLocation().pathname)
  return (
    <div className={styles.host}>
      <div className={cx(styles.scroller, focusOpen && styles.dimmed)} inert={focusOpen}>
        {children}
      </div>
      <Outlet />
    </div>
  )
}
