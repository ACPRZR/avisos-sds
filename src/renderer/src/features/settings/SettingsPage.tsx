import { useEffect, useState } from 'react'
import type { Area } from '@shared/domain/types'
import { PillButton } from '@renderer/components/PillButton'
import { api, errorMessage } from '@renderer/lib/api'
import { formatNumber, shortDay } from '@renderer/lib/format'
import { useAppStore } from '@renderer/store/app-store'
import { useViewStore, type UrgencyScale } from '@renderer/store/view-store'
import { toast } from '@renderer/store/toast-store'
import { FcpPicker } from '../setup/FcpPicker'
import { RulesEditor } from './RulesEditor'
import { TemplatesEditor } from './TemplatesEditor'
import { UsersEditor } from './UsersEditor'
import styles from './Settings.module.css'

/**
 * Configuración (US8, Fase 9). Para todos: Mi perfil, Esta PC y Acerca de.
 * Para admin: Plantillas, Usuarios y Reglas (se guardan con control de versión, T064).
 */

type Section = 'perfil' | 'pc' | 'plantillas' | 'usuarios' | 'reglas' | 'acerca'

export function SettingsPage(): React.JSX.Element | null {
  const state = useAppStore((s) => s.state)
  const [section, setSection] = useState<Section>('perfil')
  if (!state) return null
  const admin = state.me.role === 'admin'
  const sections: { id: Section; label: string; adminOnly?: boolean }[] = [
    { id: 'perfil', label: 'Mi perfil' },
    { id: 'pc', label: 'Esta PC' },
    { id: 'plantillas', label: 'Plantillas', adminOnly: true },
    { id: 'usuarios', label: 'Usuarios', adminOnly: true },
    { id: 'reglas', label: 'Reglas', adminOnly: true },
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
  const scale = useViewStore((s) => s.urgencyScale)
  const setScale = useViewStore((s) => s.setUrgencyScale)
  const [error, setError] = useState<string | null>(null)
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
          onChange={(e) => {
            setError(null)
            api.config
              .setLocal({ reduceEffects: e.target.checked })
              .catch((err: unknown) => setError(errorMessage(err)))
          }}
        />
        Reducir efectos visuales (menos animación y sin desenfoque; útil en PCs lentas)
      </label>
      <p className={styles.hint}>
        El modo para carpetas de red llega con la Fase 6 (varios usuarios a la vez).
      </p>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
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
