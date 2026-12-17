import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, LayoutGrid, Settings, TrendingUp, Upload } from 'lucide-react'
import { initials, shortDay, timeAgo } from '@renderer/lib/format'
import { useAppStore } from '@renderer/store/app-store'
import { RadialMenu, type RadialItem } from '../RadialMenu'
import { TitleStrip } from './TitleStrip'
import styles from './TopBar.module.css'

/**
 * Capa común de las pantallas principales (T023, plan §9.7): reporte actual, estado de
 * sincronización, iniciales del usuario y el botón del menú radial.
 */
export function TopBar(): React.JSX.Element | null {
  const state = useAppStore((s) => s.state)
  const navigate = useNavigate()
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])

  if (!state) return null
  const { me, current, sync } = state

  const items: RadialItem[] = [
    {
      id: 'avisos',
      label: 'Avisos',
      icon: <Bell size={18} />,
      onSelect: () => navigate('/avisos')
    },
    {
      id: 'avance',
      label: 'Avance',
      icon: <TrendingUp size={18} />,
      onSelect: () => navigate('/avance')
    },
    { id: 'fcps', label: 'FCP', icon: <LayoutGrid size={18} />, onSelect: () => navigate('/fcps') },
    {
      id: 'config',
      label: 'Configuración',
      icon: <Settings size={18} />,
      onSelect: () => navigate('/config')
    }
  ]
  if (me.role === 'admin') {
    items.push({
      id: 'cargar',
      label: 'Cargar reporte',
      icon: <Upload size={18} />,
      onSelect: () => navigate('/cargar')
    })
  }

  return (
    <>
      <TitleStrip>
        <span className={styles.brand}>
          Indicadores · {current ? `Reporte ${shortDay(current.loadedAt)}` : 'Sin reporte'}
        </span>
        <span className={styles.sync} title={sync.lastDataChangeAt ?? undefined}>
          Datos {timeAgo(sync.lastDataChangeAt, now)}
        </span>
        {sync.conflicts.length > 0 && (
          // Copias en conflicto de OneDrive (T051): lleva a Configuración → Diagnóstico, que explica qué hacer.
          <button
            type="button"
            className={styles.conflicts}
            onClick={() => navigate('/config', { state: { section: 'diagnostico' } })}
          >
            {sync.conflicts.length === 1
              ? '1 copia en conflicto'
              : `${sync.conflicts.length} copias en conflicto`}
          </button>
        )}
      </TitleStrip>
      <div className={styles.cluster}>
        <span
          className={styles.user}
          title={me.displayName}
          aria-label={`Sesión de ${me.displayName}`}
        >
          {initials(me.displayName)}
        </span>
        <RadialMenu items={items} />
      </div>
    </>
  )
}
