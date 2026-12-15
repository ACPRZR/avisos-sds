import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { UserRound, X } from 'lucide-react'
import { matchBySuffix } from '@shared/domain/participant'
import { cx } from '@renderer/lib/cx'
import pv from './Participant.module.css'

/**
 * "Vista por participante" (FR-120): un botón que se abre en un campo con el prefijo de la FCP ya
 * puesto. Solo se escriben los últimos dígitos (el ID es la FCP + 5 dígitos). Mientras se escribe
 * aparecen los que terminan así; si queda uno solo, se elige sin más clics.
 */

const SLOTS = 5
const AUTO_PICK_MS = 450

type Props = {
  fcpCode: string
  roster: string[]
  selectedId: string | null
  onSelect: (participantId: string) => void
  onClear: () => void
}

export function ParticipantSearch({
  fcpCode,
  roster,
  selectedId,
  onSelect,
  onClear
}: Props): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const timer = useRef<number | null>(null)
  const matches = useMemo(() => matchBySuffix(roster, query, 6), [roster, query])

  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current)
    },
    []
  )

  const close = (): void => {
    if (timer.current) window.clearTimeout(timer.current)
    setOpen(false)
    setQuery('')
    setActive(0)
  }

  const choose = (id: string | undefined): void => {
    if (!id) return
    close()
    onSelect(id)
  }

  const change = (value: string): void => {
    const digits = value.replace(/\D/g, '').slice(-SLOTS)
    setQuery(digits)
    setActive(0)
    if (timer.current) window.clearTimeout(timer.current)
    const found = matchBySuffix(roster, digits, 2)
    if (digits.length >= 2 && found.length === 1) {
      timer.current = window.setTimeout(() => choose(found[0]), AUTO_PICK_MS)
    }
  }

  const onKeyDown = (e: KeyboardEvent): void => {
    // Las teclas del campo son del campo: ni Esc cierra el Foco ni ← → cambian de FCP.
    if (['Escape', 'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.stopPropagation()
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      close()
    } else if (e.key === 'Enter') {
      e.preventDefault()
      choose(matches[active])
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((i) => Math.min(matches.length - 1, i + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => Math.max(0, i - 1))
    }
  }

  if (selectedId) {
    return (
      <div className={pv.search}>
        <div className={pv.selected}>
          <UserRound size={16} aria-hidden="true" />
          <span>Participante</span>
          <span className={pv.selectedId}>{selectedId.slice(fcpCode.length)}</span>
          <button
            type="button"
            className={pv.iconButton}
            aria-label="Ver la FCP (Esc)"
            title="Ver la FCP (Esc)"
            onClick={onClear}
          >
            <X size={16} />
          </button>
        </div>
      </div>
    )
  }

  if (!open) {
    return (
      <div className={pv.search}>
        <button
          type="button"
          className={pv.pill}
          onClick={() => setOpen(true)}
          disabled={roster.length === 0}
          title={roster.length === 0 ? 'Esta FCP no tiene participantes en el reporte' : undefined}
        >
          <UserRound size={16} aria-hidden="true" />
          Vista por participante
        </button>
      </div>
    )
  }

  const typed = query.padStart(SLOTS, ' ')
  return (
    <div className={pv.search}>
      <div className={pv.field} role="search">
        <span className={pv.prefix}>{fcpCode}</span>
        <span className={pv.slots}>
          {[...typed].map((ch, i) => (
            <span key={i} className={cx(pv.slot, ch !== ' ' && pv.slotOn)} aria-hidden="true">
              {ch === ' ' ? '·' : ch}
            </span>
          ))}
          <input
            className={pv.input}
            value={query}
            autoFocus
            inputMode="numeric"
            aria-label={`Últimos dígitos del ID del participante en ${fcpCode}`}
            aria-controls="participant-matches"
            onChange={(e) => change(e.target.value)}
            onKeyDown={onKeyDown}
          />
        </span>
        <button
          type="button"
          className={pv.iconButton}
          aria-label="Cerrar la búsqueda"
          onClick={close}
        >
          <X size={16} />
        </button>
      </div>

      {query.length > 0 && matches.length > 0 && (
        <ul id="participant-matches" className={pv.matches} role="listbox">
          {matches.map((id, n) => (
            <li key={id}>
              <button
                type="button"
                role="option"
                aria-selected={n === active}
                className={pv.match}
                style={{ '--n': n } as React.CSSProperties}
                onMouseEnter={() => setActive(n)}
                onClick={() => choose(id)}
              >
                {id.slice(0, id.length - query.length)}
                <span className={pv.matchEnd}>{id.slice(-query.length)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {query.length >= 2 && matches.length === 0 && (
        <p className={pv.none} role="status">
          No aparece en el reporte de esta FCP: no tiene pendientes, o el número no es de aquí.
        </p>
      )}
    </div>
  )
}
