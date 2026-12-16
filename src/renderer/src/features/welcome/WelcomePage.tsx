import { useRef, useState, type CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import photo from '@renderer/assets/welcome/bienvenida.jpg'
import { GlassBubble } from '@renderer/components/GlassBubble'
import { TitleStrip } from '@renderer/components/layout/TitleStrip'
import { cx } from '@renderer/lib/cx'
import { shortDay } from '@renderer/lib/format'
import { circularReveal } from '@renderer/motion/circularReveal'
import { useViewStore } from '@renderer/store/view-store'
import { useAppStore } from '@renderer/store/app-store'
import styles from './WelcomePage.module.css'

/**
 * Bienvenida (plan §9.4): foto a pantalla completa + velo, burbuja de vidrio con el nombre.
 * Se entra con clic, tap, Enter o Espacio: el texto se desvanece, una capa negra crece en círculo
 * desde la burbuja (T039) y, debajo, la pila de casos entra desde el fondo (T043a).
 */
export function WelcomePage(): React.JSX.Element {
  const state = useAppStore((s) => s.state)
  const navigate = useNavigate()
  const name = state?.me.displayName ?? ''
  const current = state?.current
  // El tamaño del nombre se ajusta a su palabra más larga para no cortarla dentro de la burbuja.
  const longest = Math.max(4, ...name.split(/\s+/).map((w) => w.length))
  const bubbleRef = useRef<HTMLButtonElement>(null)
  const [leaving, setLeaving] = useState(false)

  const enter = async (): Promise<void> => {
    if (leaving || !bubbleRef.current) return
    setLeaving(true)
    const finish = await circularReveal(bubbleRef.current.getBoundingClientRect())
    useViewStore.getState().setPlayEntry(true)
    // Entra a la última vista elegida en esta PC: Pila o Círculos (FR-029).
    navigate(useViewStore.getState().layout === 'grid' ? '/fcps' : '/')
    finish()
  }

  return (
    <div className={cx(styles.screen, leaving && styles.entering)}>
      <img className={styles.photo} src={photo} alt="" aria-hidden="true" />
      <div className={styles.veil} aria-hidden="true" />
      <TitleStrip />
      <GlassBubble
        ref={bubbleRef}
        className={cx(leaving && styles.leaving)}
        onActivate={() => void enter()}
        breathing
        autoFocus
        ariaLabel={`Bienvenido, ${name}. Entrar`}
      >
        <span className={styles.hello}>Bienvenido,</span>
        <span className={styles.name} style={{ '--longest': longest } as CSSProperties}>
          {name}
        </span>
        <span className={styles.hint}>toca para entrar</span>
      </GlassBubble>
      <p className={styles.footer}>
        {current ? `Reporte ${shortDay(current.loadedAt)}` : 'Sin reporte'} · Indicadores
      </p>
    </div>
  )
}
