import { useCallback, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Download, Send, Upload } from 'lucide-react'
import { CircleButton } from '@renderer/components/CircleButton'
import { Counter } from '@renderer/components/Counter'
import { EmptyState } from '@renderer/components/EmptyState'
import { FilterList } from '@renderer/components/FilterList'
import { Pill } from '@renderer/components/Pill'
import { PillButton } from '@renderer/components/PillButton'
import { ProgressLine } from '@renderer/components/ProgressLine'
import { Ring } from '@renderer/components/Ring'
import { api, errorMessage } from '@renderer/lib/api'
import { cx } from '@renderer/lib/cx'
import { shortDay } from '@renderer/lib/format'
import { useStackNavigation } from '@renderer/motion/useStackNavigation'
import { useAppStore } from '@renderer/store/app-store'
import { toast } from '@renderer/store/toast-store'
import { useViewStore, type Filter, type Scope } from '@renderer/store/view-store'
import { SendNoticeDialog } from '../notices/SendNoticeDialog'
import { ViewSwitch } from '@renderer/components/ViewSwitch'
import { UrgentStack } from './UrgentStack'
import { useUrgentView } from './useUrgentView'
import styles from './UrgentPage.module.css'

/**
 * Casos urgentes (US2, plan §9.6): solo las FCP con algo fuera de zona, ordenadas por urgencia,
 * en una pila diagonal 3D. El Foco (US10) se abre encima, como ruta hija.
 */

const SCOPE_OPTIONS: { value: Scope; label: string }[] = [
  { value: 'area', label: 'Mi área' },
  { value: 'all', label: 'Todas' }
]

export function UrgentPage(): React.JSX.Element | null {
  const state = useAppStore((s) => s.state)
  const view = useUrgentView()
  const navigate = useNavigate()
  const location = useLocation()
  const index = useViewStore((s) => s.index)
  const setIndex = useViewStore((s) => s.setIndex)
  const setScope = useViewStore((s) => s.setScope)
  const setFilter = useViewStore((s) => s.setFilter)
  const setFocusOrigin = useViewStore((s) => s.setFocusOrigin)
  const playEntry = useViewStore((s) => s.playEntry)
  const setPlayEntry = useViewStore((s) => s.setPlayEntry)
  const containerRef = useRef<HTMLDivElement>(null)
  const [noticeFor, setNoticeFor] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)

  const focusOpen = location.pathname.startsWith('/foco/')
  const rows = useMemo(() => view?.rows ?? [], [view])
  const safeIndex = Math.min(index, Math.max(0, rows.length - 1))

  const open = useCallback(
    (code: string, el: HTMLElement) => {
      const target = el.querySelector('.urgent-code') ?? el
      const r = target.getBoundingClientRect()
      setFocusOrigin({ x: r.left, y: r.top, width: r.width, height: r.height })
      const i = rows.findIndex((row) => row.code === code)
      if (i >= 0) setIndex(i)
      navigate(`/foco/${code}`)
    },
    [rows, navigate, setFocusOrigin, setIndex]
  )

  const nav = useStackNavigation({
    container: containerRef,
    count: rows.length,
    index: safeIndex,
    onIndex: setIndex,
    onOpen: () => {
      const code = rows[safeIndex]?.code
      const el = code ? document.getElementById(`fcp-${code}`) : null
      if (code && el) open(code, el)
    },
    enabled: !focusOpen
  })

  const onEntered = useCallback(() => setPlayEntry(false), [setPlayEntry])

  if (!state || !view) return null

  if (!state.current) {
    return state.me.role === 'admin' ? (
      <EmptyState
        title="Sin reporte"
        description="Carga el Excel Reporte_Indicadores para ver los casos urgentes."
        action={
          <PillButton
            variant="primary"
            icon={<Upload size={16} />}
            onClick={() => navigate('/cargar')}
          >
            Cargar reporte
          </PillButton>
        }
      />
    ) : (
      <EmptyState
        title="Esperando reporte"
        description="Todavía no hay un reporte publicado. Cuando un admin lo publique, aparecerá aquí solo."
      />
    )
  }

  const day = shortDay(state.current.loadedAt)
  const scopeText = view.scope === 'area' ? 'en tu área' : 'en todas las FCP'
  const scopeControl = view.hasArea ? (
    <Pill label="Qué FCP ver" options={SCOPE_OPTIONS} value={view.scope} onChange={setScope} />
  ) : (
    <p className={styles.note}>Mi área: todas las FCP</p>
  )

  if (rows.length === 0) {
    return (
      <div className={styles.page}>
        <EmptyState
          tone="calm"
          visual={
            <Ring value={1} tone="calm" label="Todo en zona">
              <span className={styles.calmCheck}>✓</span>
            </Ring>
          }
          title="Sin casos urgentes"
          description={`Todo está en zona ${scopeText} · reporte ${day}`}
          action={scopeControl}
        />
      </div>
    )
  }

  const current = rows[safeIndex]
  return (
    <div ref={containerRef} className={cx(styles.page, focusOpen && styles.focusOpen)}>
      <header className={styles.header}>
        <h1 className={styles.title}>
          <span>Casos</span>
          <span className="urgent-code" style={{ '--i': 1 } as CSSProperties}>
            Urgentes
          </span>
        </h1>
        <p className={styles.subtitle}>
          {rows.length} FCP fuera de zona {scopeText} · reporte {day}
        </p>
      </header>

      <UrgentStack
        rows={rows}
        index={safeIndex}
        onOpen={open}
        dimmed={focusOpen}
        entering={playEntry}
        onEntered={onEntered}
      />

      <aside className={styles.side}>
        <ViewSwitch current="stack" />
        <FilterList
          label="Filtrar por indicador"
          items={view.filters}
          value={view.filter}
          onChange={(id) => setFilter(id as Filter)}
        />
        {scopeControl}
        <PillButton
          icon={<Download size={16} />}
          disabled={exporting}
          onClick={() => {
            // Exporta lo que se está viendo: Mi área o todas, con el filtro de indicador activo (US9).
            setExporting(true)
            api.exports
              .pendings({
                fcpCodes: view.scopeCodes,
                indicators: view.filter === 'all' ? 'all' : [view.filter]
              })
              .then((name) => name && toast(`Exportado: ${name}`, 'calm'))
              .catch((e: unknown) => toast(errorMessage(e)))
              .finally(() => setExporting(false))
          }}
        >
          {exporting ? 'Exportando…' : 'Exportar a Excel'}
        </PillButton>
      </aside>

      <footer className={styles.footer}>
        <Counter index={safeIndex} total={rows.length} />
        <div className={styles.progress}>
          <ProgressLine value={(safeIndex + 1) / rows.length} label="Posición en la pila" />
        </div>
        <CircleButton
          variant="urgent"
          label="Anterior"
          icon={<ChevronLeft size={18} />}
          onClick={nav.prev}
          disabled={safeIndex === 0}
        />
        <CircleButton
          variant="urgent"
          label="Siguiente"
          icon={<ChevronRight size={18} />}
          onClick={nav.next}
          disabled={safeIndex >= rows.length - 1}
        />
        <PillButton
          variant="primary"
          icon={<Send size={16} />}
          onClick={() => current && setNoticeFor(current.code)}
          disabled={!current || state.sync.readOnly}
          title={current ? `Enviar aviso a ${current.code}` : undefined}
        >
          Avisar
        </PillButton>
      </footer>

      <p className="sr-only" aria-live="polite">
        {current &&
          `Caso ${safeIndex + 1} de ${rows.length}: ${current.code}, urgencia ${Math.round(current.score * 100)} %`}
      </p>

      <Outlet />
      {noticeFor && <SendNoticeDialog fcpCode={noticeFor} onClose={() => setNoticeFor(null)} />}
    </div>
  )
}
