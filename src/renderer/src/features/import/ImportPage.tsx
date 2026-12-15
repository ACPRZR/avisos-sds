import { useEffect, useRef, useState, type DragEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { FileSpreadsheet, Upload, X } from 'lucide-react'
import type { ImportPreview } from '@shared/ipc-contract'
import { INDICATOR_LABELS } from '@shared/domain/indicator-ids'
import { Pill } from '@renderer/components/Pill'
import { PillButton } from '@renderer/components/PillButton'
import { api, errorMessage } from '@renderer/lib/api'
import { cx } from '@renderer/lib/cx'
import { formatNumber } from '@renderer/lib/format'
import { toast } from '@renderer/store/toast-store'
import { DatabaseSource } from './DatabaseSource'
import styles from './ImportPage.module.css'

/**
 * Cargar reporte (T033, US1): soltar o elegir el Excel → vista previa (conteos, hojas faltantes,
 * descartes, diferencias con el Excel) → fecha de corte editable → Publicar. Solo admin.
 * US11: el mismo flujo con un corte de la base avisos_sds ("Base de datos").
 */

type Source = 'excel' | 'database'
const SOURCES: { value: Source; label: string }[] = [
  { value: 'excel', label: 'Archivo Excel' },
  { value: 'database', label: 'Base de datos' }
]

const STATUS_NOTE: Record<string, string> = {
  missing_sheet: 'Falta la hoja',
  missing_columns: 'Faltan columnas',
  disabled: 'Desactivado'
}

export function ImportPage(): React.JSX.Element {
  const navigate = useNavigate()
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [source, setSource] = useState<Source>('excel')
  const previewIdRef = useRef<string | null>(null)

  // Si se sale de la pantalla sin publicar, se libera la vista previa (tiene el Excel en memoria).
  useEffect(() => {
    previewIdRef.current = preview?.previewId ?? null
  }, [preview])
  useEffect(
    () => () => {
      if (previewIdRef.current)
        void api.reports.discard(previewIdRef.current).catch(() => undefined)
    },
    []
  )

  const run = async (action: () => Promise<void>): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const pick = (): Promise<void> =>
    run(async () => {
      const result = await api.reports.pickAndPreview()
      if (result) setPreview(result)
    })

  const onDrop = (e: DragEvent): void => {
    e.preventDefault()
    setDragging(false)
    const file = e.dataTransfer.files[0]
    if (!file) return
    void run(async () => setPreview(await api.reports.previewPath(api.files.pathForFile(file))))
  }

  const changeCutoff = (cutoffDate: string): void => {
    if (!preview || !cutoffDate) return
    void run(async () => setPreview(await api.reports.recompute(preview.previewId, cutoffDate)))
  }

  const discard = (): void => {
    if (preview) void api.reports.discard(preview.previewId).catch(() => undefined)
    setPreview(null)
    setError(null)
  }

  const publish = (): void => {
    if (!preview) return
    void run(async () => {
      await api.reports.publish(preview.previewId)
      previewIdRef.current = null
      toast(
        `Reporte publicado: ${formatNumber(preview.totalOutOfZone)} casos fuera de zona`,
        'calm'
      )
      navigate('/')
    })
  }

  return (
    <div
      className={styles.page}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => e.preventDefault()}
    >
      <header className={styles.header}>
        <p className={styles.label}>
          Admin · {source === 'database' ? 'Base de datos avisos_sds' : 'Reporte_Indicadores'}
        </p>
        <h1 className={styles.title}>Cargar reporte</h1>
        {!preview && (
          <Pill<Source>
            label="Origen del reporte"
            options={SOURCES}
            value={source}
            onChange={setSource}
          />
        )}
      </header>

      {!preview && source === 'database' && (
        <DatabaseSource busy={busy} run={run} onPreview={setPreview} />
      )}

      {!preview && source === 'excel' && (
        <div
          className={cx(styles.drop, dragging && styles.dragging)}
          onDragOver={(e) => {
            e.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <FileSpreadsheet size={40} strokeWidth={1.25} aria-hidden="true" />
          <p className={styles.dropTitle}>
            {busy ? 'Leyendo el archivo…' : 'Suelta aquí el Excel'}
          </p>
          <p className={styles.dropHint}>Reporte_Indicadores (.xlsx)</p>
          <PillButton icon={<Upload size={16} />} onClick={() => void pick()} disabled={busy}>
            Elegir archivo
          </PillButton>
        </div>
      )}

      {preview && (
        <section className={styles.preview} aria-busy={busy}>
          <div className={styles.fileRow}>
            <span className={styles.fileName}>{preview.fileName}</span>
            <label className={styles.cutoff}>
              Fecha de corte
              <input
                type="date"
                value={preview.cutoffDate}
                onChange={(e) => changeCutoff(e.target.value)}
                disabled={busy}
              />
            </label>
            <div className={styles.actions}>
              <PillButton icon={<X size={16} />} onClick={discard} disabled={busy}>
                Elegir otro
              </PillButton>
              <PillButton
                variant="primary"
                onClick={publish}
                disabled={!preview.canPublish || busy}
              >
                Publicar reporte
              </PillButton>
            </div>
          </div>

          {preview.errors.length > 0 && (
            <div className={styles.errors} role="alert">
              <strong>No se puede publicar</strong>
              <ul>
                {preview.errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </div>
          )}

          {preview.warnings.length > 0 && (
            <ul className={styles.warnings}>
              {preview.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}

          <p className={styles.totals}>
            <strong>{formatNumber(preview.totalOutOfZone)}</strong> casos fuera de zona en{' '}
            <strong>{formatNumber(preview.fcpsWithOutOfZone)}</strong> FCP ·{' '}
            {formatNumber(preview.fcpCount)} FCP en el reporte
          </p>

          <table className={styles.table}>
            <thead>
              <tr>
                <th>Indicador</th>
                <th>Hoja</th>
                <th>Pendientes</th>
                <th>Fuera de zona</th>
                <th>Descartadas</th>
                <th>Distintas al Excel</th>
              </tr>
            </thead>
            <tbody>
              {preview.summaries.map((s) => (
                <tr key={s.id} className={cx(s.status !== 'ok' && styles.inactive)}>
                  <td>{INDICATOR_LABELS[s.id].label}</td>
                  <td>{s.sheet}</td>
                  {s.status === 'ok' ? (
                    <>
                      <td>{formatNumber(s.rows)}</td>
                      <td>
                        {formatNumber(s.outOfZone)}
                        {s.severe > 0 && (
                          <span className={styles.note}> · {formatNumber(s.severe)} excesivo</span>
                        )}
                        {s.fcpLevelOutOfZone > 0 && (
                          <span className={styles.note}>
                            {' '}
                            · {formatNumber(s.fcpLevelOutOfZone)} nivel FCP
                          </span>
                        )}
                      </td>
                      <td>{formatNumber(s.skipped)}</td>
                      <td>{formatNumber(s.mismatches)}</td>
                    </>
                  ) : (
                    <td colSpan={4}>
                      {STATUS_NOTE[s.status]}
                      {s.missingColumns.length > 0 && `: ${s.missingColumns.join(', ')}`}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>

          {preview.skippedByReason.length > 0 && (
            <details className={styles.details}>
              <summary>Filas descartadas y su motivo</summary>
              <ul>
                {preview.skippedByReason.map((g) => (
                  <li key={`${g.indicatorId}-${g.reason}`}>
                    {INDICATOR_LABELS[g.indicatorId].label}: {g.reason} · {formatNumber(g.count)}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}

      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
