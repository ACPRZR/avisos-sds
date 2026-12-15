import { useEffect, useState } from 'react'
import { Database, Eye, Pencil } from 'lucide-react'
import type { DbConnection, DbStatus, ImportPreview } from '@shared/ipc-contract'
import { PillButton } from '@renderer/components/PillButton'
import { api, errorMessage } from '@renderer/lib/api'
import { formatNumber } from '@renderer/lib/format'
import styles from './DatabaseSource.module.css'

/**
 * Cargar reporte → "Base de datos" (US11, T081). Muestra la conexión de esta PC a avisos_sds,
 * la lista de cortes y abre la vista previa de uno (la misma que con el Excel).
 * La contraseña nunca pasa por la app: va en pgpass.conf (FR-009).
 */

const DEFAULT_CONNECTION: DbConnection = {
  host: 'localhost',
  port: 5432,
  database: 'avisos_sds',
  user: 'postgres'
}

const longDate = new Intl.DateTimeFormat('es-PE', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC'
})
const formatCutoff = (iso: string): string => longDate.format(new Date(`${iso}T00:00:00Z`))
const formatLoaded = (value: string | null): string =>
  value ? value.replace('T', ' ').slice(0, 16) : '—'

type Props = {
  busy: boolean
  run: (action: () => Promise<void>) => Promise<void>
  onPreview: (preview: ImportPreview) => void
}

export function DatabaseSource({ busy, run, onPreview }: Props): React.JSX.Element {
  const [status, setStatus] = useState<DbStatus | null>(null)
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState<DbConnection | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    api.reports
      .dbStatus()
      .then((s) => {
        if (alive) setStatus(s)
      })
      .catch((e: unknown) => {
        if (alive) setStatus({ connection: null, ok: false, error: errorMessage(e), cutoffs: [] })
      })
    return () => {
      alive = false
    }
  }, [])

  const values = form ?? status?.connection ?? DEFAULT_CONNECTION
  const showForm = !!status && (editing || !status.connection)
  const set = (patch: Partial<DbConnection>): void => setForm({ ...values, ...patch })

  const save = async (): Promise<void> => {
    setSaving(true)
    setFormError(null)
    try {
      const next = await api.reports.dbConfigure(values)
      setStatus(next)
      setForm(null)
      setEditing(!next.ok)
    } catch (e) {
      setFormError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  if (!status) return <p className={styles.hint}>Conectando con la base…</p>

  return (
    <section className={styles.panel} aria-busy={busy || saving}>
      {status.connection && !showForm && (
        <div className={styles.connection}>
          <Database size={18} aria-hidden="true" />
          <span className={styles.target}>
            {status.connection.user}@{status.connection.host}:{status.connection.port}/
            {status.connection.database}
          </span>
          <span className={status.ok ? styles.ok : styles.bad}>
            {status.ok ? 'Conectada' : 'Sin conexión'}
          </span>
          <PillButton icon={<Pencil size={14} />} onClick={() => setEditing(true)}>
            Cambiar
          </PillButton>
        </div>
      )}
      {status.error && !showForm && (
        <p className={styles.error} role="alert">
          {status.error}
        </p>
      )}

      {showForm && (
        <form
          className={styles.form}
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <p className={styles.hint}>
            Conexión de esta PC a la base. La contraseña no se guarda en la app: va en{' '}
            <code>%APPDATA%\postgresql\pgpass.conf</code> (servidor:puerto:*:usuario:contraseña).
          </p>
          <div className={styles.fields}>
            <label className={styles.field}>
              <span className={styles.label}>Servidor</span>
              <input
                className={styles.input}
                value={values.host}
                onChange={(e) => set({ host: e.target.value })}
              />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Puerto</span>
              <input
                className={styles.input}
                inputMode="numeric"
                value={String(values.port)}
                onChange={(e) => set({ port: Number(e.target.value.replace(/\D/g, '')) || 0 })}
              />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Base</span>
              <input
                className={styles.input}
                value={values.database}
                onChange={(e) => set({ database: e.target.value })}
              />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Usuario</span>
              <input
                className={styles.input}
                value={values.user}
                onChange={(e) => set({ user: e.target.value })}
              />
            </label>
          </div>
          <div className={styles.formActions}>
            {status.connection && (
              <PillButton
                onClick={() => {
                  setEditing(false)
                  setForm(null)
                }}
              >
                Cancelar
              </PillButton>
            )}
            <PillButton type="submit" variant="primary" disabled={saving}>
              {saving ? 'Probando…' : 'Guardar y probar'}
            </PillButton>
          </div>
          {(formError ?? status.error) && (
            <p className={styles.error} role="alert">
              {formError ?? status.error}
            </p>
          )}
        </form>
      )}

      {status.ok && !showForm && status.cutoffs.length === 0 && (
        <p className={styles.hint}>
          La base todavía no tiene cortes. Se cargan con <code>npm run db:csv</code> y{' '}
          <code>db/cargar_corte.sql</code>.
        </p>
      )}

      {status.ok && !showForm && status.cutoffs.length > 0 && (
        <table className={styles.table}>
          <thead>
            <tr>
              <th scope="col">Corte</th>
              <th scope="col">Cargado</th>
              <th scope="col">Archivos</th>
              <th scope="col">Filas</th>
              <th scope="col">
                <span className="sr-only">Acción</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {status.cutoffs.map((c) => (
              <tr key={c.id}>
                <td className={styles.date}>{formatCutoff(c.cutoffDate)}</td>
                <td className={styles.mono}>{formatLoaded(c.loadedAt)}</td>
                <td className={styles.mono}>{c.files} / 6</td>
                <td className={styles.mono}>
                  {formatNumber(c.rowsLoaded)}
                  {c.rowsRejected > 0 && (
                    <span className={styles.rejected}>
                      {' '}
                      · {formatNumber(c.rowsRejected)} rechazadas
                    </span>
                  )}
                </td>
                <td>
                  <PillButton
                    icon={<Eye size={16} />}
                    disabled={busy}
                    onClick={() =>
                      void run(async () => onPreview(await api.reports.previewDatabase(c.id)))
                    }
                  >
                    Ver vista previa
                  </PillButton>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
