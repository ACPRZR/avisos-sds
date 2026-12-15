import { useMemo, useState, type CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import { normalizeText } from '@shared/domain/normalize'
import { Pill } from '@renderer/components/Pill'
import { cx } from '@renderer/lib/cx'
import { formatNumber } from '@renderer/lib/format'
import { useAppStore } from '@renderer/store/app-store'
import { useViewStore, type Scope } from '@renderer/store/view-store'
import { useUrgentView } from '../urgent/useUrgentView'
import styles from './FcpListPage.module.css'

/**
 * Lista de FCP (T043c): pantalla secundaria con el lenguaje circular. Primero las que tienen casos,
 * en orden de urgencia y teñidas según su intensidad; después las que están en zona.
 * Elegir una abre el Foco (y al cerrarlo se vuelve aquí).
 */
export function FcpListPage(): React.JSX.Element | null {
  const state = useAppStore((s) => s.state)
  const view = useUrgentView()
  const setScope = useViewStore((s) => s.setScope)
  const navigate = useNavigate()
  const [query, setQuery] = useState('')

  const items = useMemo(() => {
    if (!state || !view) return []
    const urgency = new Map(view.rows.map((r, i) => [r.code, { row: r, rank: i }]))
    const scope = view.scopeCodes === 'all' ? null : new Set(view.scopeCodes)
    const q = normalizeText(query)
    return state.fcps
      .filter((f) => !scope || scope.has(f.code))
      .filter((f) => !q || normalizeText(`${f.code} ${f.pf} ${f.sds} ${f.zona}`).includes(q))
      .map((f) => ({ fcp: f, urgency: urgency.get(f.code) ?? null }))
      .sort(
        (a, b) =>
          (a.urgency?.rank ?? Infinity) - (b.urgency?.rank ?? Infinity) ||
          a.fcp.code.localeCompare(b.fcp.code)
      )
  }, [state, view, query])

  if (!state || !view) return null

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.label}>
            {formatNumber(view.rows.length)} con casos · {formatNumber(items.length)} en la lista
          </p>
          <h1 className={styles.title}>FCP</h1>
        </div>
        <div className={styles.tools}>
          <input
            className={styles.search}
            type="search"
            placeholder="Buscar por código, PF, SDS o Zona"
            aria-label="Buscar FCP"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {view.hasArea && (
            <Pill<Scope>
              label="Qué FCP ver"
              options={[
                { value: 'area', label: 'Mi área' },
                { value: 'all', label: 'Todas' }
              ]}
              value={view.scope}
              onChange={setScope}
            />
          )}
        </div>
      </header>

      <ul className={styles.grid}>
        {items.map(({ fcp, urgency }) => (
          <li key={fcp.code}>
            <button
              type="button"
              className={cx(styles.circle, urgency ? styles.urgent : styles.calm)}
              style={{ '--i': urgency?.row.intensity ?? 0 } as CSSProperties}
              onClick={() => navigate(`/foco/${fcp.code}`, { state: { from: '/fcps' } })}
              aria-label={
                urgency
                  ? `${fcp.code}: ${fcp.total} casos fuera de zona, urgencia ${Math.round(urgency.row.score * 100)} %`
                  : `${fcp.code}: en zona`
              }
            >
              <span className={cx(styles.code, urgency && 'urgent-code')}>{fcp.code}</span>
              <span className={styles.meta}>
                {urgency ? `${formatNumber(fcp.total)} casos` : 'En zona'}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
