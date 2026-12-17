import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { describeConflicts } from '@shared/domain/conflicts'
import type { Area } from '@shared/domain/types'
import { PillButton } from '@renderer/components/PillButton'
import { api, errorMessage } from '@renderer/lib/api'
import { formatDateTime, formatNumber, shortDay } from '@renderer/lib/format'
import { useAppStore } from '@renderer/store/app-store'
import { useViewStore, type UrgencyScale } from '@renderer/store/view-store'
import { toast } from '@renderer/store/toast-store'
import { FcpPicker } from '../setup/FcpPicker'
import { RulesEditor } from './RulesEditor'
import { TemplatesEditor } from './TemplatesEditor'
import { UsersEditor } from './UsersEditor'
import styles from './Settings.module.css'

/**
 * Configuración (US8, Fase 9). Para todos: Mi perfil, Esta PC, Diagnóstico (T051) y Acerca de.
 * Para admin: Plantillas, Usuarios y Reglas (se guardan con control de versión, T064).
 * Se puede abrir en una sección: `navigate('/config', { state: { section: 'diagnostico' } })`.
 */

type Section = 'perfil' | 'pc' | 'plantillas' | 'usuarios' | 'reglas' | 'diagnostico' | 'acerca'

export function SettingsPage(): React.JSX.Element | null {
  const state = useAppStore((s) => s.state)
  const location = useLocation()
  const requested = (location.state as { section?: Section } | null)?.section
  // La sección elegida a mano vale para esta navegación; una navegación nueva con `section` la reemplaza.
  const [chosen, setChosen] = useState<{ key: string; section: Section } | null>(null)
  const section: Section =
    chosen && chosen.key === location.key
      ? chosen.section
      : (requested ?? chosen?.section ?? 'perfil')
  const setSection = (s: Section): void => setChosen({ key: location.key, section: s })
  if (!state) return null
  const admin = state.me.role === 'admin'
  const sections: { id: Section; label: string; adminOnly?: boolean }[] = [
    { id: 'perfil', label: 'Mi perfil' },
    { id: 'pc', label: 'Esta PC' },
    { id: 'plantillas', label: 'Plantillas', adminOnly: true },
    { id: 'usuarios', label: 'Usuarios', adminOnly: true },
    { id: 'reglas', label: 'Reglas', adminOnly: true },
    { id: 'diagnostico', label: 'Diagnóstico' },
    { id: 'acerca', label: 'Acerca de' }
  ]
  const visible = sections.filter((s) => admin || !s.adminOnly)
  const active = visible.some((s) => s.id === section) ? section : 'perfil'

  return (
    <div className={styles.page}>
      <nav className={styles.nav} aria-label="Secciones de configuración">
        <h1 className={styles.navTitle}>Configuración</h1>
        {visible.map((s) => (
          <button
            key={s.id}
            type="button"
            className={styles.navItem}
            aria-current={s.id === active}
            onClick={() => setSection(s.id)}
          >
            {s.label}
          </button>
        ))}
      </nav>
      <main className={styles.content} aria-live="polite">
        <h2 className={styles.h2}>{visible.find((s) => s.id === active)?.label}</h2>
        {active === 'perfil' && <ProfileSection />}
        {active === 'pc' && <LocalSection />}
        {active === 'plantillas' && <TemplatesEditor />}
        {active === 'usuarios' && <UsersEditor />}
        {active === 'reglas' && <RulesEditor />}
        {active === 'diagnostico' && <DiagnosticsSection />}
        {active === 'acerca' && <AboutSection />}
      </main>
    </div>
  )
}

/** Mi perfil: nombre visible y Mi área (FR-100, FR-102). */
function ProfileSection(): React.JSX.Element | null {
  const state = useAppStore((s) => s.state)
  const [name, setName] = useState<string | null>(null)
  const [area, setArea] = useState<Area | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!state) return null

  const displayName = name ?? state.profile?.displayName ?? state.me.displayName
  const current = area ?? state.profile?.areaFcpCodes ?? 'all'
  const dirty = name !== null || area !== null

  const save = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      await api.profile.save({ displayName: displayName.trim(), areaFcpCodes: current })
      setName(null)
      setArea(null)
      toast('Perfil guardado', 'calm')
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={styles.card}>
      <label className={styles.field}>
        <span className={styles.label}>Tu nombre (así te ven los demás)</span>
        <input
          className={styles.input}
          value={displayName}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={current === 'all'}
          onChange={(e) => setArea(e.target.checked ? 'all' : [])}
        />
        Mi área son todas las FCP
      </label>
      {current !== 'all' && (
        <FcpPicker options={state.fcpDirectory} value={current} onChange={setArea} />
      )}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <div className={styles.actions}>
        <PillButton
          variant="primary"
          disabled={!dirty || busy || !displayName.trim() || state.sync.readOnly}
          onClick={() => void save()}
        >
          {busy ? 'Guardando…' : 'Guardar perfil'}
        </PillButton>
      </div>
    </div>
  )
}

/** Esta PC: ajustes locales (no se comparten). */
function LocalSection(): React.JSX.Element | null {
  const reduce = useAppStore((s) => s.state?.prefs.reduceEffects ?? false)
  const network = useAppStore((s) => s.state?.prefs.networkFolderMode ?? false)
  const scale = useViewStore((s) => s.urgencyScale)
  const setScale = useViewStore((s) => s.setUrgencyScale)
  const [error, setError] = useState<string | null>(null)
  const setLocal = (patch: { reduceEffects?: boolean; networkFolderMode?: boolean }): void => {
    setError(null)
    api.config.setLocal(patch).catch((err: unknown) => setError(errorMessage(err)))
  }
  const scales: { value: UrgencyScale; label: string; hint: string }[] = [
    {
      value: 'heat',
      label: 'Rojo → naranja → ámbar (en prueba)',
      hint: 'Lo más urgente en rojo intenso; lo menos urgente, en ámbar.'
    },
    {
      value: 'red',
      label: 'Solo rojo (la de antes)',
      hint: 'Todos en rojo; cambia solo la intensidad.'
    }
  ]
  return (
    <div className={styles.card}>
      <fieldset className={styles.field}>
        <legend className={styles.label}>Colores de urgencia (solo en esta PC)</legend>
        {scales.map((s) => (
          <label key={s.value} className={styles.check} title={s.hint}>
            <input
              type="radio"
              name="urgency-scale"
              checked={scale === s.value}
              onChange={() => setScale(s.value)}
            />
            {s.label}
          </label>
        ))}
      </fieldset>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={reduce}
          onChange={(e) => setLocal({ reduceEffects: e.target.checked })}
        />
        Reducir efectos visuales (menos animación y sin desenfoque; útil en PCs lentas)
      </label>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={network}
          onChange={(e) => setLocal({ networkFolderMode: e.target.checked })}
        />
        Modo carpeta de red
      </label>
      <p className={styles.hint}>
        Revisa la carpeta cada 2 segundos en vez de esperar el aviso de Windows. Actívalo si los
        cambios de los demás tardan en aparecer, por ejemplo en una carpeta compartida de la red.
      </p>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

/**
 * Diagnóstico (T051, FR-063): copias en conflicto de OneDrive con qué son y qué hacer, y el estado de la
 * sincronización. Para todos: cualquiera puede ver que algo anda raro y avisarle a un admin.
 */
function DiagnosticsSection(): React.JSX.Element | null {
  const state = useAppStore((s) => s.state)
  if (!state) return null
  const { sync, prefs } = state
  const copies = describeConflicts(sync.conflicts)
  return (
    <>
      <div className={styles.card}>
        <h3 className={styles.cardTitle}>Copias en conflicto</h3>
        {copies.length === 0 ? (
          <p className={styles.hint}>No hay copias en conflicto. Todo en orden.</p>
        ) : (
          <>
            <p className={styles.hint}>
              OneDrive hace una copia con el nombre de la PC cuando dos versiones de un archivo
              chocan. La app sigue usando el original, así que nada se rompe, pero conviene revisar
              cada copia. Las rutas son dentro de la carpeta{' '}
              <span className={styles.mono}>Indicadores-datos</span>.
            </p>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Archivo</th>
                  <th>Qué es</th>
                  <th>Qué hacer</th>
                </tr>
              </thead>
              <tbody>
                {copies.map((c) => (
                  <tr key={c.path}>
                    <td className={styles.mono}>{c.path}</td>
                    <td>{c.what}</td>
                    <td>{c.action}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
      <div className={styles.card}>
        <h3 className={styles.cardTitle}>Sincronización</h3>
        <dl className={styles.dl}>
          <dt>Últimos datos recibidos</dt>
          <dd>{sync.lastDataChangeAt ? formatDateTime(sync.lastDataChangeAt) : '—'}</dd>
          <dt>Cómo se vigila la carpeta</dt>
          <dd>
            {prefs.networkFolderMode
              ? 'Revisión cada 2 s (modo carpeta de red)'
              : 'Aviso de Windows + revisión cada 60 s'}
          </dd>
          <dt>Líneas dañadas que se saltaron</dt>
          <dd>{formatNumber(sync.skippedLines)}</dd>
          <dt>Solo lectura</dt>
          <dd>{sync.readOnly ? `Sí: actualiza a la versión ${sync.minAppVersion}` : 'No'}</dd>
        </dl>
        <p className={styles.hint}>
          Una línea dañada suele ser un registro a medio sincronizar: se salta y se lee el resto. Si
          el número no baja después de unos minutos, avísale a un admin.
        </p>
      </div>
    </>
  )
}

/** Acerca de: versión, carpeta de datos y reporte actual. */
function AboutSection(): React.JSX.Element | null {
  const state = useAppStore((s) => s.state)
  const [folder, setFolder] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    api.setup
      .status()
      .then((s) => {
        if (alive) setFolder(s.dataFolder)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])
  if (!state) return null
  const current = state.current
  return (
    <div className={styles.card}>
      <dl className={styles.dl}>
        <dt>Versión de la app</dt>
        <dd>{state.sync.appVersion}</dd>
        <dt>Versión mínima del equipo</dt>
        <dd>{state.sync.minAppVersion}</dd>
        <dt>Carpeta de datos</dt>
        <dd>{folder ?? '—'}</dd>
        <dt>Reporte actual</dt>
        <dd>
          {current
            ? `${shortDay(current.cutoffDate ?? current.loadedAt)} · ${current.sourceFileName}`
            : 'Sin reporte'}
        </dd>
        <dt>Reportes publicados</dt>
        <dd>{formatNumber(state.reports.length)}</dd>
        <dt>Avisos registrados</dt>
        <dd>{formatNumber(state.notices.length)}</dd>
      </dl>
    </div>
  )
}
