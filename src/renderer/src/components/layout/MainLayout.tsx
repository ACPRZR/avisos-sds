import { Outlet } from 'react-router-dom'
import { CommandPalette } from '../CommandPalette'
import { TopBar } from './TopBar'
import styles from './MainLayout.module.css'

/** Pantallas principales: capa común arriba y el contenido debajo. */
export function MainLayout(): React.JSX.Element {
  return (
    <div className={styles.layout}>
      <TopBar />
      <CommandPalette />
      <main className={styles.content}>
        <Outlet />
      </main>
    </div>
  )
}
