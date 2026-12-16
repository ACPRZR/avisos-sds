import { useEffect, useMemo, useState, type KeyboardEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { INDICATOR_LABELS } from '@shared/domain/indicator-ids'
import { normalizeText } from '@shared/domain/normalize'
import type { ParticipantHit } from '@shared/ipc-contract'
import { api } from '@renderer/lib/api'
import { cx } from '@renderer/lib/cx'
import { focusHref } from '@renderer/lib/focus-route'
import { formatNumber } from '@renderer/lib/format'
import { useAppStore } from '@renderer/store/app-store'
import { Dialog } from './Dialog'
import styles from './CommandPalette.module.css'

/**
 * Búsqueda global (FR-027, T043b): `Ctrl+K` en cualquier pantalla. FCP por código, PF, SDS o
 * Zona; participantes por ID. Elegir un resultado abre el Foco de su FCP.
 */

type Result =
  | { kind: 'fcp'; code: string; detail: string; total: number }
  | { kind: 'participant'; code: string; hit: ParticipantHit }

const MAX_FCP = 8

export function CommandPalette(): React.JSX.Element {
  const navigate = useNavigate()
  const fcps = useAppStore((s) => s.state?.fcps)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [hits, setHits] = useState<{ query: string; items: ParticipantHit[] }>({
    query: '',
    items: []
  })

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent): void => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Participantes: se buscan en el main (el snapshot no está en la interfaz), con una pausa de 200 ms.
  useEffect(() => {
    const q = query.trim()
    if (q.length < 3) return
    const timer = window.setTimeout(() => {
      api.focus
        .search(q)
        .then((items) => setHits({ query: q, items }))
        .catch(() => setHits({ query: q, items: [] }))
    }, 200)
    return () => window.clearTimeout(timer)
  }, [query])

  const results = useMemo((): Result[] => {
    const q = normalizeText(query)
    if (!q || !fcps) return []
    const fcpResults: Result[] = fcps
      .filter((f) => normalizeText(`${f.code} ${f.pf} ${f.sds} ${f.zona}`).includes(q))
      .sort((a, b) => b.total - a.total || a.code.localeCompare(b.code))
      .slice(0, MAX_FCP)
      .map((f) => ({
        kind: 'fcp',
        code: f.code,
        detail: [f.pf, f.zona].filter(Boolean).join(' · '),
        total: f.total
      }))
    const people: Result[] =
      hits.query === query.trim()
        ? hits.items.map((hit) => ({ kind: 'participant', code: hit.fcpCode, hit }))
        : []
    return [...fcpResults, ...people]
  }, [query, fcps, hits])

  const close = (): void => {
    setOpen(false)
    setQuery('')
    setActive(0)
  }

  const choose = (r: Result | undefined): void => {
    if (!r) return
    close()
    // El Foco se abre sobre la pantalla actual (FR-030); desde otras pantallas, sobre la Pila.
    const from = window.location.hash.slice(1) || '/'
    navigate(focusHref(from.split('/foco/')[0], r.code), {
      state: r.kind === 'participant' ? { from, participant: r.hit.participantId } : { from }
    })
  }

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((i) => Math.min(results.length - 1, i + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => Math.max(0, i - 1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      choose(results[active])
    }
  }

  return (
    <Dialog open={open} onClose={close} title="Buscar · Ctrl+K">
      <input
        className={styles.input}
        autoFocus
        placeholder="Código de FCP, PF, SDS, Zona o ID de participante"
        aria-label="Buscar"
        aria-controls="palette-results"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value)
          setActive(0)
        }}
        onKeyDown={onKeyDown}
      />
      <ul id="palette-results" role="listbox" className={styles.list}>
        {results.map((r, i) => (
          <li
            key={r.kind === 'fcp' ? `f-${r.code}` : `p-${r.hit.participantId}`}
            role="option"
            aria-selected={i === active}
            className={cx(styles.item, i === active && styles.active)}
            onMouseEnter={() => setActive(i)}
            onClick={() => choose(r)}
          >
            {r.kind === 'fcp' ? (
              <>
                <span className={styles.code}>{r.code}</span>
                <span className={styles.detail}>{r.detail}</span>
                <span className={styles.count}>
                  {r.total > 0 ? `${formatNumber(r.total)} casos` : 'en zona'}
                </span>
              </>
            ) : (
              <>
                <span className={styles.code}>{r.hit.participantId}</span>
                <span className={styles.detail}>
                  {r.hit.indicators.map((id) => INDICATOR_LABELS[id].short).join(' · ')}
                </span>
                <span className={styles.count}>{r.code}</span>
              </>
            )}
          </li>
        ))}
        {query.trim() && results.length === 0 && <li className={styles.empty}>Sin resultados</li>}
      </ul>
    </Dialog>
  )
}
