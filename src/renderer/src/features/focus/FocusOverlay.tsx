import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent
} from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  NotebookPen,
  Pencil,
  Send
} from 'lucide-react'
import { INDICATOR_IDS, INDICATOR_LABELS } from '@shared/domain/indicator-ids'
import type { FocusData, FocusPetal } from '@shared/domain/focus'
import type { ParticipantView } from '@shared/domain/participant'
import type { IndicatorId } from '@shared/domain/types'
import { CircleButton } from '@renderer/components/CircleButton'
import { Counter } from '@renderer/components/Counter'
import { CountUp } from '@renderer/components/CountUp'
import { PillButton } from '@renderer/components/PillButton'
import { Ring } from '@renderer/components/Ring'
import { api } from '@renderer/lib/api'
import { cx } from '@renderer/lib/cx'
import { formatPhone, timeAgo } from '@renderer/lib/format'
import { reducedEffects } from '@renderer/motion/circularReveal'
import { useAppStore } from '@renderer/store/app-store'
import { useViewStore } from '@renderer/store/view-store'
import { SendNoticeDialog } from '../notices/SendNoticeDialog'
import { useUrgentView } from '../urgent/useUrgentView'
import { backLabel, focusBase, focusHref } from '@renderer/lib/focus-route'
import { DetailPanel } from './DetailPanel'
import { FcpSidePanel } from './FcpSidePanel'
import { ParticipantBack, ParticipantPetal } from './ParticipantFace'
import { ParticipantSearch } from './ParticipantSearch'
import pv from './Participant.module.css'
import { formatDelay } from './detail-columns'
import styles from './Focus.module.css'

/**
 * Foco de una FCP (US10, plan §9.12): el lugar central de información de una FCP.
 * Movimiento (sistema de Airtable): todo nace de un punto, primero la estructura (líneas guía)
 * y luego el contenido, por tiempos con retraso escalonado. Esc retrocede un nivel.
 */

const CLOSE_MS = 400
/** Distancia del centro a cada pétalo, en unidades del dibujo de las líneas (ver CSS). */
const LINE_REACH = 23.5

function cssValue(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

/** Mitad del giro del centro (ms): ahí cambian el tema y los pétalos (canto de la moneda). */
function halfFlip(): number {
  return reducedEffects() ? 0 : (parseFloat(cssValue('--dur-flip')) || 760) / 2
}

/** Vista por participante activa (FR-120–FR-123), asociada a su FCP. */
type ParticipantMode = { code: string; view: ParticipantView; green: boolean; leaving: boolean }

/** Ángulos iguales empezando arriba (−90°). */
function angleOf(i: number, n: number): number {
  return -90 + (360 / n) * i
}

export function FocusOverlay(): React.JSX.Element {
  const { codigo = '' } = useParams()
  const code = codigo.toUpperCase()
  const navigate = useNavigate()
  // Al cerrar se vuelve a donde se abrió (pila, lista de FCP o búsqueda).
  const location = useLocation()
  const navState = location.state as { from?: string; participant?: string } | null
  const returnTo = navState?.from ?? (focusBase(location.pathname) || '/')
  // Desde Ctrl+K o el detalle se puede llegar con un participante ya elegido.
  const wantedParticipant = navState?.participant ?? null
  const view = useUrgentView()
  const setIndex = useViewStore((s) => s.setIndex)
  const origin = useViewStore((s) => s.focusOrigin)
  const setFocusOrigin = useViewStore((s) => s.setFocusOrigin)

  // Los datos y el detalle quedan asociados a su FCP: al cambiar de código no hay que "vaciarlos".
  const [loaded, setLoaded] = useState<{ key: string; data: FocusData | null } | null>(null)
  const [detailState, setDetailState] = useState<{ code: string; id: IndicatorId } | null>(null)
  const [closing, setClosing] = useState(false)
  // Diálogo "Enviar aviso": por FCP (con participantes agregados desde el detalle) o, desde la
  // vista por participante, aviso por participante (FR-124).
  const [notice, setNotice] = useState<{
    code: string
    ids: string[]
    participant?: string
  } | null>(null)
  // Panel de contacto y notas (US5), asociado a su FCP como el resto del estado del Foco.
  const [panelFor, setPanelFor] = useState<string | null>(null)
  const [pmode, setPmode] = useState<ParticipantMode | null>(null)
  const flipTimer = useRef<number | null>(null)
  const openedFromNav = useRef<string | null>(null)
  // Al volver de la vista por participante, los pétalos de la FCP reaparecen sin la espera inicial.
  const [quickFor, setQuickFor] = useState<string | null>(null)
  const summary = useAppStore((s) => s.state?.fcps.find((f) => f.code === code) ?? null)
  const readOnly = useAppStore((s) => s.state?.sync.readOnly ?? false)
  const rootRef = useRef<HTMLDivElement>(null)
  const codeRef = useRef<HTMLSpanElement>(null)

  const rows = view?.rows ?? []
  const position = rows.findIndex((r) => r.code === code)
  const urgency = position >= 0 ? rows[position] : null
  const scopeKey = JSON.stringify(view?.scopeCodes ?? 'all')
  const loadKey = `${code}|${scopeKey}`
  const data = loaded?.key === loadKey ? loaded.data : null
  const missing = loaded?.key === loadKey && loaded.data === null
  const detail = detailState?.code === code ? detailState.id : null
  const setDetail = (id: IndicatorId | null): void => setDetailState(id ? { code, id } : null)
  const noticeOpen = notice?.code === code
  const picked = noticeOpen ? notice.ids : []
  const noticeParticipant = noticeOpen ? notice.participant : undefined
  const canNotice = !readOnly && !!summary && summary.total > 0
  const progress = summary?.progress ?? null
  const openNotice = (ids: string[] = []): void =>
    setNotice({ code, ids: [...new Set([...picked, ...ids])] })
  const openParticipantNotice = (participant: string): void =>
    setNotice({ code, ids: [], participant })

  // Vista por participante: el centro gira y, a mitad del giro, cambian el tema y los pétalos.
  const pActive = pmode?.code === code ? pmode : null
  const noticeFromView = (): void =>
    flipped && pActive ? openParticipantNotice(pActive.view.participantId) : openNotice()
  const flipped = !!pActive && !pActive.leaving
  const green = !!pActive?.green
  const atHalfFlip = (fn: () => void): void => {
    if (flipTimer.current) window.clearTimeout(flipTimer.current)
    flipTimer.current = window.setTimeout(fn, halfFlip())
  }
  const showParticipant = (view: ParticipantView): void => {
    setDetailState(null)
    setPmode({ code: view.fcpCode, view, green: false, leaving: false })
    atHalfFlip(() =>
      setPmode((p) =>
        p && p.view.participantId === view.participantId ? { ...p, green: true } : p
      )
    )
  }
  const openParticipant = (participantId: string): void => {
    api.focus
      .participant(code, participantId)
      .then((v) => v && showParticipant(v))
      .catch(() => undefined)
  }
  const closeParticipant = (): void => {
    setPmode((p) => (p ? { ...p, leaving: true } : p))
    atHalfFlip(() => {
      setPmode(null)
      setQuickFor(code)
    })
  }

  useEffect(
    () => () => {
      if (flipTimer.current) window.clearTimeout(flipTimer.current)
    },
    []
  )

  // Llegada con un participante (Ctrl+K): primero se abre el Foco y después gira (una sola vez).
  useEffect(() => {
    const key = `${code}|${wantedParticipant}`
    if (!wantedParticipant || !data || openedFromNav.current === key) return
    const timer = window.setTimeout(
      () => {
        openedFromNav.current = key
        api.focus
          .participant(code, wantedParticipant)
          .then((v) => {
            if (!v) return
            setDetailState(null)
            setPmode({ code: v.fcpCode, view: v, green: false, leaving: false })
            if (flipTimer.current) window.clearTimeout(flipTimer.current)
            flipTimer.current = window.setTimeout(
              () => setPmode((p) => (p ? { ...p, green: true } : p)),
              halfFlip()
            )
          })
          .catch(() => undefined)
      },
      reducedEffects() ? 0 : 900
    )
    return () => window.clearTimeout(timer)
  }, [code, wantedParticipant, data])

  // Datos del Foco (los pendientes viven en el main; aquí solo llega lo de esta FCP).
  useEffect(() => {
    let alive = true
    api.focus
      .get(code, JSON.parse(scopeKey) as string[] | 'all')
      .then((d) => {
        if (alive) setLoaded({ key: loadKey, data: d })
      })
      .catch(() => {
        if (alive) setLoaded({ key: loadKey, data: null })
      })
    return () => {
      alive = false
    }
  }, [code, scopeKey, loadKey])

  // El código viaja desde su lugar en la pila hasta el centro y crece (0–600 ms).
  useLayoutEffect(() => {
    const el = codeRef.current
    if (!el || !origin) return
    setFocusOrigin(null)
    if (reducedEffects()) return
    const r = el.getBoundingClientRect()
    const dx = origin.x + origin.width / 2 - (r.left + r.width / 2)
    const dy = origin.y + origin.height / 2 - (r.top + r.height / 2)
    const scale = origin.height / Math.max(1, r.height)
    el.animate(
      [{ transform: `translate(${dx}px, ${dy}px) scale(${scale})` }, { transform: 'none' }],
      {
        duration: parseFloat(cssValue('--dur-center')) || 600,
        easing: cssValue('--ease-out-expo') || 'ease-out'
      }
    )
  }, [code, origin, setFocusOrigin])

  useEffect(() => {
    rootRef.current?.focus()
  }, [])

  const close = useCallback(() => {
    if (closing) return
    setClosing(true)
    window.setTimeout(() => navigate(returnTo), reducedEffects() ? 150 : CLOSE_MS)
  }, [closing, navigate, returnTo])

  const go = (delta: number): void => {
    const next = rows[position + delta]
    if (position < 0 || !next) return
    setPmode(null)
    setIndex(position + delta)
    navigate(focusHref(location.pathname, next.code), { replace: true, state: { from: returnTo } })
  }

  const onKeyDown = (e: KeyboardEvent): void => {
    // Las teclas dentro de un diálogo (Enviar aviso, contacto y notas) son de ese diálogo:
    // su Esc lo cierra a él, no al Foco.
    if ((e.target as HTMLElement).closest('dialog')) return
    if (e.key === 'Escape') {
      e.preventDefault()
      if (detail) setDetail(null)
      else if (flipped) closeParticipant()
      else close()
      return
    }
    if (e.key === 'Tab') {
      // Diálogo modal: el foco del teclado no sale del Foco.
      const focusables = [
        ...(rootRef.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input, [tabindex="0"]'
        ) ?? [])
      ]
      if (focusables.length === 0) return
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
      return
    }
    if (detail || (e.target as HTMLElement).tagName === 'INPUT') return
    if (e.key === 'ArrowRight') {
      e.preventDefault()
      go(1)
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      go(-1)
    }
  }

  const petals = data?.petals ?? []
  // En la vista por participante (ya en verde) los pétalos son sus indicadores.
  const pItems = green && pActive ? pActive.view.indicators : null
  const n = Math.max(1, (pItems ?? petals).length)
  const top = [...petals].sort((a, b) => b.areaShare - a.areaShare).slice(0, 2)
  const intensity = urgency?.intensity ?? 0.6
  const selectedPetal = petals.find((p) => p.id === detail) ?? null

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label={`Foco de ${code}`}
      tabIndex={-1}
      className={cx(
        'urgency-tint',
        styles.overlay,
        closing && styles.closing,
        detail && styles.withDetail,
        green && pv.green
      )}
      onKeyDown={onKeyDown}
      style={{ '--i': intensity } as CSSProperties}
    >
      <div className={styles.bar}>
        <button type="button" className={styles.back} onClick={close}>
          <ArrowLeft size={16} aria-hidden="true" /> {backLabel(location.pathname)}
        </button>
        {(position >= 0 || data) && (
          <div className={styles.nav}>
            {data && (
              <ParticipantSearch
                key={code}
                fcpCode={code}
                roster={data.roster}
                selectedId={flipped && pActive ? pActive.view.participantId : null}
                onSelect={openParticipant}
                onClear={closeParticipant}
              />
            )}
            {position >= 0 && <Counter index={position} total={rows.length} />}
            <CircleButton
              label="FCP anterior"
              icon={<ChevronLeft size={18} />}
              onClick={() => go(-1)}
              disabled={position <= 0}
            />
            <CircleButton
              label="FCP siguiente"
              icon={<ChevronRight size={18} />}
              onClick={() => go(1)}
              disabled={position < 0 || position >= rows.length - 1}
            />
          </div>
        )}
      </div>

      <div
        key={code}
        className={styles.stage}
        onClick={(e) => e.target === e.currentTarget && close()}
      >
        {/* Luz roja difuminada detrás: le da al vidrio algo que difuminar. */}
        <div className={styles.glow} aria-hidden="true" />
        {pItems?.map((item, i) =>
          item.status === 'late' ? (
            <div
              key={`pglow-${item.id}`}
              className={styles.glowPetal}
              aria-hidden="true"
              style={{ '--a': `${angleOf(i, n)}deg`, '--share': 0.8 } as CSSProperties}
            />
          ) : null
        )}
        {!pItems &&
          top.map((p) => {
            const i = petals.indexOf(p)
            return (
              <div
                key={`glow-${p.id}`}
                className={styles.glowPetal}
                aria-hidden="true"
                style={{ '--a': `${angleOf(i, n)}deg`, '--share': p.areaShare } as CSSProperties}
              />
            )
          })}

        {!pItems && <SeverityStar petals={petals} />}

        <svg className={styles.lines} viewBox="0 0 100 100" aria-hidden="true">
          {(pItems ?? petals).map((p, i) => {
            const a = (angleOf(i, n) * Math.PI) / 180
            return (
              <line
                key={`${pItems ? 'p' : 'f'}-${p.id}`}
                x1="50"
                y1="50"
                x2={50 + LINE_REACH * Math.cos(a)}
                y2={50 + LINE_REACH * Math.sin(a)}
                pathLength={1}
              />
            )
          })}
        </svg>

        {pItems?.map((item, i) => (
          <ParticipantPetal key={`p-${item.id}`} item={item} index={i} angle={angleOf(i, n)} />
        ))}
        {!pItems &&
          petals.map((p, i) => (
            <Petal
              key={p.id}
              petal={p}
              index={i}
              count={n}
              active={detail === p.id}
              quick={quickFor === code}
              onOpen={() => setDetail(p.id)}
            />
          ))}

        {/* El círculo nace de un punto; el código va en una capa aparte para poder viajar desde la pila. */}
        {/* El centro es una moneda: adelante la FCP; atrás el participante (gira 180°). */}
        <div className={cx(pv.flipper, flipped && pv.flipped)}>
          <div className={styles.lens}>
            <div className={styles.lensRing}>
              <Ring
                value={urgency?.score ?? 0}
                tone="urgent"
                size="var(--lens-size)"
                thickness={1.5}
                label={`Urgencia ${Math.round((urgency?.score ?? 0) * 100)} de 100`}
              />
            </div>
          </div>
          <div className={styles.lensContent}>
            <span ref={codeRef} className={cx('urgent-code', 'is-live', styles.lensCode)}>
              {code}
            </span>
            <span className={styles.lensScore}>
              Urgencia {urgency ? Math.round(urgency.score * 100) : '—'}
            </span>
            {missing && <span className={styles.lensScore}>Sin casos en el reporte actual</span>}
          </div>
          <ParticipantBack view={pActive?.view ?? null} />
        </div>
      </div>

      {data && (
        <>
          <div
            className={cx(styles.chip, styles.chipTopLeft)}
            style={{ '--c': 0 } as CSSProperties}
          >
            <span className={styles.chipLabel}>Contacto</span>
            <span className={styles.chipValue}>
              {summary?.contact ? (
                <>
                  {summary.contact.name || 'Sin nombre'} ·{' '}
                  <span className={styles.phone}>{formatPhone(summary.contact.phone)}</span>
                </>
              ) : (
                'Sin contacto registrado'
              )}
            </span>
            <CircleButton
              label="Enviar aviso por WhatsApp"
              icon={<MessageCircle size={18} />}
              onClick={noticeFromView}
              disabled={!canNotice}
            />
            <CircleButton
              label="Editar contacto y ver notas"
              icon={<Pencil size={16} />}
              onClick={() => setPanelFor(code)}
            />
          </div>
          <div
            className={cx(styles.chip, styles.chipTopRight)}
            style={{ '--c': 1 } as CSSProperties}
          >
            <span className={styles.chipLabel}>Último aviso</span>
            <span className={styles.chipValue}>
              {summary?.lastNotice
                ? `${timeAgo(summary.lastNotice.at)} · ${summary.lastNotice.byName}`
                : 'Sin avisos registrados'}
            </span>
          </div>
          <div
            className={cx(styles.chip, styles.chipBottomRight)}
            style={{ '--c': 2 } as CSSProperties}
          >
            <Ring
              value={progress?.status === 'measured' ? progress.ratio : 0}
              tone={progress?.status === 'measured' && progress.ratio >= 0.5 ? 'calm' : 'urgent'}
              size="var(--circle-btn)"
              thickness={6}
              label={
                progress?.status === 'measured'
                  ? `Avance del último aviso: ${Math.round(progress.ratio * 100)} %`
                  : 'Avance del último aviso: sin medir'
              }
            >
              <span className={styles.chipTiny}>
                {progress?.status === 'measured' ? `${Math.round(progress.ratio * 100)}%` : '—'}
              </span>
            </Ring>
            <span className={styles.chipLabel}>Avance</span>
            <span className={styles.chipValue}>
              {!progress
                ? 'Sin avisos todavía'
                : progress.status === 'waiting'
                  ? `Esperando el próximo reporte · ${progress.baseline} casos al avisar`
                  : `${progress.resolved} de ${progress.baseline} resueltos`}
            </span>
          </div>
          <div
            className={cx(styles.chip, styles.chipBottomLeft)}
            style={{ '--c': 3 } as CSSProperties}
          >
            <span className={styles.chipLabel}>PF · SDS · Zona</span>
            <span className={styles.chipValue}>
              {[data.fcp.pf, data.fcp.sds, data.fcp.zona].filter(Boolean).join(' · ') ||
                'Sin datos del maestro'}
            </span>
          </div>
          <div className={styles.footer} style={{ '--c': 4 } as CSSProperties}>
            <span className={styles.multi}>
              {flipped && pActive ? (
                <>
                  {pActive.view.participantId} · {pActive.view.clear} de {pActive.view.total} al día
                </>
              ) : (
                <>
                  {data.multiIndicatorParticipants}{' '}
                  {data.multiIndicatorParticipants === 1 ? 'participante' : 'participantes'} en 2+
                  indicadores · {data.totalOutOfZone} casos
                </>
              )}
            </span>
            <PillButton icon={<NotebookPen size={16} />} onClick={() => setPanelFor(code)}>
              Notas{summary?.notes.length ? ` (${summary.notes.length})` : ''}
            </PillButton>
            <PillButton
              variant="primary"
              icon={<Send size={16} />}
              onClick={noticeFromView}
              disabled={!canNotice}
            >
              Enviar aviso
            </PillButton>
          </div>
        </>
      )}

      {detail && selectedPetal && data && !pActive && (
        <DetailPanel
          code={code}
          petal={selectedPetal}
          rows={data.details[detail] ?? []}
          onClose={() => setDetail(null)}
          onAddToNotice={(ids) => openNotice(ids)}
          onOpenParticipant={openParticipant}
        />
      )}

      {panelFor === code && <FcpSidePanel code={code} onClose={() => setPanelFor(null)} />}

      {noticeOpen && (
        <SendNoticeDialog
          fcpCode={code}
          participantIds={picked}
          participantId={noticeParticipant}
          onClose={() => setNotice(null)}
        />
      )}
    </div>
  )
}

function Petal({
  petal,
  index,
  count,
  active,
  quick = false,
  onOpen
}: {
  petal: FocusPetal
  index: number
  count: number
  active: boolean
  /** Sin la espera inicial (al volver de la vista por participante). */
  quick?: boolean
  onOpen: () => void
}): React.JSX.Element {
  const a = angleOf(index, count)
  const rad = (a * Math.PI) / 180
  // La máscara crece desde el punto del pétalo más cercano al centro.
  const ox = 50 - 50 * Math.cos(rad)
  const oy = 50 - 50 * Math.sin(rad)
  const label = INDICATOR_LABELS[petal.id]
  return (
    <button
      type="button"
      className={cx(styles.petal, active && styles.petalActive, quick && pv.quick)}
      style={
        {
          '--a': `${a}deg`,
          '--pi': index,
          '--ox': `${ox}%`,
          '--oy': `${oy}%`,
          '--share': petal.areaShare
        } as CSSProperties
      }
      onClick={onOpen}
      aria-label={`${label.label}: ${petal.outOfZone} casos fuera de zona, peor atraso ${formatDelay(petal.worst)}, ${Math.round(petal.areaShare * 100)} % del área. Ver detalle`}
    >
      <span className={styles.petalName}>{label.short}</span>
      <span className={styles.petalNumber}>
        <CountUp value={petal.outOfZone} delayMs={(quick ? 0 : 600) + index * 60} />
      </span>
      <span className={styles.petalMeta}>máx {formatDelay(petal.worst)}</span>
      <span className={styles.petalMeta}>{Math.round(petal.areaShare * 100)} % del área</span>
    </button>
  )
}

/** Estrella de severidad (plan §9.12): 6 puntas, cada una mide la porción del área de su indicador. */
function SeverityStar({ petals }: { petals: FocusPetal[] }): React.JSX.Element {
  const points = INDICATOR_IDS.map((id, i) => {
    const share = petals.find((p) => p.id === id)?.areaShare ?? 0
    const a = ((-90 + 60 * i) * Math.PI) / 180
    const r = 6 + 40 * Math.min(1, share * 2.5)
    return `${50 + r * Math.cos(a)},${50 + r * Math.sin(a)}`
  }).join(' ')
  return (
    <svg className={styles.star} viewBox="0 0 100 100" aria-hidden="true">
      <polygon points={points} />
    </svg>
  )
}
