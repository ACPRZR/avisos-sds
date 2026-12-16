import { useEffect, useRef } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAppStore } from '@renderer/store/app-store'
import { useViewStore } from '@renderer/store/view-store'
import { EmptyState } from '../EmptyState'
import { Toaster } from '../Toaster'
import { ReadOnlyBanner } from './ReadOnlyBanner'
import { TitleStrip } from './TitleStrip'

/**
 * Capa raíz (T023): arranca el store y decide a dónde ir.
 * - Sin carpeta configurada, o sin perfil → configuración inicial.
 * - Al abrir la app ya configurada → bienvenida.
 */
export function RootLayout(): React.JSX.Element {
  const boot = useAppStore((s) => s.boot)
  const state = useAppStore((s) => s.state)
  const error = useAppStore((s) => s.error)
  const reduceEffects = useAppStore((s) => s.state?.prefs.reduceEffects ?? false)
  const urgencyScale = useViewStore((s) => s.urgencyScale)
  const location = useLocation()
  const navigate = useNavigate()
  const routed = useRef(false)

  useEffect(() => {
    void useAppStore.getState().init()
  }, [])

  // "Reducir efectos" de esta PC (FR-081): los estilos y las animaciones leen este atributo.
  useEffect(() => {
    document.documentElement.dataset['reduceEffects'] = String(reduceEffects)
  }, [reduceEffects])

  // Colores de urgencia de esta PC (FR-023): "heat" (rojo → ámbar, en prueba) o "red".
  useEffect(() => {
    document.documentElement.dataset['urgencyScale'] = urgencyScale
  }, [urgencyScale])

  useEffect(() => {
    if (boot === 'loading' || boot === 'error') return
    // En solo lectura no se puede guardar el perfil: se entra con el nombre local.
    const needsSetup =
      boot === 'setup' || (state !== null && state.profile === null && !state.sync.readOnly)
    if (needsSetup) {
      routed.current = true
      if (location.pathname !== '/setup') navigate('/setup', { replace: true })
      return
    }
    if (!routed.current) {
      routed.current = true
      navigate('/bienvenida', { replace: true })
    }
  }, [boot, state, location.pathname, navigate])

  if (boot === 'loading') return <TitleStrip />
  if (boot === 'error') {
    return (
      <>
        <TitleStrip>Indicadores</TitleStrip>
        <EmptyState title="No se pudo abrir" description={error} />
      </>
    )
  }

  return (
    <>
      <ReadOnlyBanner />
      <Outlet />
      <Toaster />
    </>
  )
}
