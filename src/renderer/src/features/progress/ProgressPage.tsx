import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { INDICATOR_LABELS } from '@shared/domain/indicator-ids'
import { EmptyState } from '@renderer/components/EmptyState'
import { Ring } from '@renderer/components/Ring'
import { formatNumber, shortDay, timeAgo } from '@renderer/lib/format'
import { useAppStore } from '@renderer/store/app-store'
import { useUrgentView } from '../urgent/useUrgentView'
import styles from './ProgressPage.module.css'

/**
 * Avance (US4, T062): cuánto se resolvió entre el reporte anterior y el actual (global y por
 * indicador) y qué FCP siguen sin mejora después de recibir un aviso. Respeta "Mi área".
 */
export function ProgressPage(): React.JSX.Element | null {
  const state = useAppStore((s) => s.state)
  const view = useUrgentView()
  const navigate = useNavigate()

  const lists = useMemo(() => {
    if (!state || !view) return { stuck: [], waiting: 0, improving: 0 }
    const scope = view.scopeCodes === 'all' ? null : new Set(view.scopeCodes)
    const visible = state.fcps.filter((f) => !scope || scope.has(f.code))
    const measured = visible.filter((f) => f.progress?.status === 'measured')
    return {
      stuck: measured
        .filter(
          (f) =>
            f.progress?.status === 'measured' &&
            f.progress.resolved === 0 &&
            f.progress.baseline > 0
        )
        .sort((a, b) => (b.daysSinceNotice ?? 0) - (a.daysSinceNotice ?? 0) || b.total - a.total),
      waiting: visible.filter((f) => f.progress?.status === 'waiting').length,
      improving: measured.filter(
        (f) => f.progress?.status === 'measured' && f.progress.resolved > 0
      ).length
    }
  }, [state, view])

  if (!state || !view) return null
  const progress = state.progress
  const reportDay = (id: string): string => {
    const r = state.reports.find((x) => x.id === id)
    return r ? shortDay(r.cutoffDate ?? r.loadedAt) : '—'
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <p className={styles.label}>
          {progress
            ? `Reporte ${reportDay(progress.previousReportId)} → ${reportDay(progress.currentReportId)}`
            : 'Avance entre reportes'}
        </p>
        <h1 className={styles.title}>Avance</h1>
      </header>

      {!progress ? (
        <EmptyState
          title="Falta un segundo reporte"
          description="El avance compara el reporte anterior con el actual. Aparecerá apenas se publique el próximo."
        />
      ) : (
        <>
          <section className={styles.hero} aria-label="Avance global">
            <Ring
              value={progress.ratio}
              tone={progress.ratio >= 0.5 ? 'calm' : 'urgent'}
              size="var(--bubble-size)"
              thickness={2}
              label={`${Math.round(progress.ratio * 100)} % de los casos del reporte anterior ya se resolvieron`}
            >
              <span className={styles.big}>{Math.round(progress.ratio * 100)}%</span>
              <span className={styles.small}>resuelto</span>
            </Ring>
            <dl className={styles.facts}>
              <div>
                <dt>Resueltos</dt>
                <dd>
                  {formatNumber(progress.resolved)} de {formatNumber(progress.before)}
                </dd>
              </div>
              <div>
                <dt>Nuevos fuera de zona</dt>
                <dd>{formatNumber(progress.added)}</dd>
              </div>
              <div>
                <dt>Fuera de zona ahora</dt>
                <dd>{formatNumber(progress.now)}</dd>
              </div>
            </dl>
          </section>

          <section aria-labelledby="by-indicator">
            <h2 id="by-indicator" className={styles.h2}>
              Por indicador
            </h2>
            <ul className={styles.indicators}>
              {progress.byIndicator.map((r) => {
                const ratio = r.before === 0 ? 1 : r.resolved / r.before
                return (
                  <li key={r.id} className={styles.indicator}>
                    <Ring
                      value={ratio}
                      tone={ratio >= 0.5 ? 'calm' : 'urgent'}
                      size="var(--circle-btn)"
                      thickness={6}
                      label={`${INDICATOR_LABELS[r.id].label}: ${Math.round(ratio * 100)} % resuelto`}
                    >
                      <span className={styles.tiny}>{Math.round(ratio * 100)}%</span>
                    </Ring>
                    <span className={styles.name}>{INDICATOR_LABELS[r.id].label}</span>
                    <span className={styles.numbers}>
                      {formatNumber(r.resolved)}/{formatNumber(r.before)} resueltos · +
                      {formatNumber(r.added)} nuevos · {formatNumber(r.now)} ahora
                    </span>
                  </li>
                )
              })}
            </ul>
          </section>
        </>
      )}

      <section aria-labelledby="stuck">
        <h2 id="stuck" className={styles.h2}>
          Sin mejora después del aviso ({lists.stuck.length})
        </h2>
        <p className={styles.note}>
          {formatNumber(lists.improving)} FCP mejoraron después del aviso ·{' '}
          {formatNumber(lists.waiting)} esperan el próximo reporte para medirse
        </p>
        {lists.stuck.length === 0 ? (
          <p className={styles.note}>Ninguna: todas las FCP avisadas resolvieron algo.</p>
        ) : (
          <ul className={styles.stuck}>
            {lists.stuck.map((f) => (
              <li key={f.code}>
                <button
                  type="button"
                  className={styles.stuckItem}
                  onClick={() => navigate(`/avance/foco/${f.code}`, { state: { from: '/avance' } })}
                >
                  <span className={styles.code}>{f.code}</span>
                  <span>
                    {f.progress?.baseline} casos al avisar · aviso{' '}
                    {timeAgo(f.lastNotice?.at ?? null)} por {f.lastNotice?.byName}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
