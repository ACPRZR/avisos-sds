import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Ban, Send } from 'lucide-react'
import type { NoticeView } from '@shared/domain/types'
import { normalizeText } from '@shared/domain/normalize'
import { CircleButton } from '@renderer/components/CircleButton'
import { Dialog } from '@renderer/components/Dialog'
import { EmptyState } from '@renderer/components/EmptyState'
import { Pill } from '@renderer/components/Pill'
import { PillButton } from '@renderer/components/PillButton'
import { api, errorMessage } from '@renderer/lib/api'
import { cx } from '@renderer/lib/cx'
import { formatDateTime, formatNumber, isWithinDays } from '@renderer/lib/format'
import { useAppStore } from '@renderer/store/app-store'
import { toast } from '@renderer/store/toast-store'
import { SendNoticeDialog } from './SendNoticeDialog'
import styles from './Notices.module.css'

/**
 * Historial de avisos (T050): filtros por persona, fecha y FCP; anular con motivo (solo el autor
 * o un admin); los anulados se ven tachados. Desde aquí se puede volver a avisar a una FCP.
 */

type Range = '7' | '30' | 'all'
const RANGES: { value: Range; label: string }[] = [
  { value: '7', label: '7 días' },
  { value: '30', label: '30 días' },
  { value: 'all', label: 'Todo' }
]

export function NoticesPage(): React.JSX.Element | null {
  const state = useAppStore((s) => s.state)
  const navigate = useNavigate()
  const [user, setUser] = useState('')
  const [range, setRange] = useState<Range>('30')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [voiding, setVoiding] = useState<NoticeView | null>(null)
  // Avisar otra vez: a la FCP o, si fue un aviso por participante (FR-124), por ese participante.
  const [sendFor, setSendFor] = useState<{ code: string; participant?: string } | null>(null)

  const people = useMemo(() => {
    const byUser = new Map<string, string>()
    for (const n of state?.notices ?? []) byUser.set(n.by, n.byName)
    return [...byUser].sort((a, b) => a[1].localeCompare(b[1]))
  }, [state?.notices])

  const list = useMemo(() => {
    const q = normalizeText(query)
    return (state?.notices ?? []).filter(
      (n) =>
        (!user || n.by === user) &&
        (range === 'all' || isWithinDays(n.at, Number(range))) &&
        (!q ||
          normalizeText(n.fcpCode).includes(q) ||
          normalizeText(n.participantId ?? '').includes(q))
    )
  }, [state?.notices, user, range, query])

  if (!state) return null
  const me = state.me
  const canVoid = (n: NoticeView): boolean =>
    !n.voided && !state.sync.readOnly && (n.by === me.username || me.role === 'admin')

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.label}>
            {formatNumber(list.length)} de {formatNumber(state.notices.length)} avisos
          </p>
          <h1 className={styles.title}>Avisos</h1>
        </div>
        <div className={styles.tools}>
          <input
            className={styles.search}
            type="search"
            placeholder="Buscar FCP"
            aria-label="Buscar FCP"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select
            className={styles.select}
            aria-label="Filtrar por persona"
            value={user}
            onChange={(e) => setUser(e.target.value)}
          >
            <option value="">Todas las personas</option>
            {people.map(([username, name]) => (
              <option key={username} value={username}>
                {name}
              </option>
            ))}
          </select>
          <Pill<Range> label="Fecha" options={RANGES} value={range} onChange={setRange} />
        </div>
      </header>

      {list.length === 0 ? (
        <EmptyState
          title={state.notices.length === 0 ? 'Todavía no hay avisos' : 'Sin avisos con ese filtro'}
          description={
            state.notices.length === 0
              ? 'Cuando alguien envíe un aviso desde el Foco de una FCP, aparecerá aquí.'
              : 'Prueba con otra fecha o persona.'
          }
        />
      ) : (
        <ul className={styles.list}>
          {list.map((n) => (
            <li key={n.id} className={cx(styles.item, n.voided && styles.voided)}>
              <button
                type="button"
                className={styles.itemMain}
                aria-expanded={open === n.id}
                onClick={() => setOpen(open === n.id ? null : n.id)}
              >
                <span className={styles.when}>{formatDateTime(n.at)}</span>
                <span className={styles.code}>{n.fcpCode}</span>
                <span className={styles.who}>{n.byName}</span>
                <span className={styles.cases}>
                  {formatNumber(n.photo.cases)} {n.photo.cases === 1 ? 'caso' : 'casos'}
                </span>
                <span className={styles.snippet}>
                  {n.participantId
                    ? `Aviso por el participante ${n.participantId}`
                    : n.message.split('\n')[0]}
                </span>
              </button>
              <div className={styles.itemActions}>
                <CircleButton
                  label={
                    n.participantId
                      ? `Avisar otra vez por ${n.participantId}`
                      : `Avisar otra vez a ${n.fcpCode}`
                  }
                  icon={<Send size={16} />}
                  onClick={() =>
                    setSendFor({ code: n.fcpCode, participant: n.participantId ?? undefined })
                  }
                  disabled={state.sync.readOnly}
                />
                {canVoid(n) && (
                  <CircleButton
                    label="Anular aviso"
                    icon={<Ban size={16} />}
                    onClick={() => setVoiding(n)}
                  />
                )}
              </div>
              {n.voided && (
                <p className={styles.voidNote}>
                  Anulado por {n.voided.byName} {formatDateTime(n.voided.at)}: {n.voided.reason}
                </p>
              )}
              {open === n.id && (
                <div className={styles.expanded}>
                  <pre className={styles.fullMessage}>{n.message}</pre>
                  <PillButton
                    onClick={() =>
                      navigate(`/avisos/foco/${n.fcpCode}`, { state: { from: '/avisos' } })
                    }
                  >
                    Ver el Foco de {n.fcpCode}
                  </PillButton>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {voiding && <VoidDialog notice={voiding} onClose={() => setVoiding(null)} />}
      {sendFor && (
        <SendNoticeDialog
          fcpCode={sendFor.code}
          participantId={sendFor.participant}
          onClose={() => setSendFor(null)}
        />
      )}
    </div>
  )
}

function VoidDialog({
  notice,
  onClose
}: {
  notice: NoticeView
  onClose: () => void
}): React.JSX.Element {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const confirm = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      await api.notices.void(notice.id, reason.trim())
      toast('Aviso anulado')
      onClose()
    } catch (e) {
      setError(errorMessage(e))
      setBusy(false)
    }
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={`Anular aviso a ${notice.fcpCode}`}
      actions={
        <>
          <PillButton onClick={onClose}>Cancelar</PillButton>
          <PillButton
            variant="primary"
            disabled={!reason.trim() || busy}
            onClick={() => void confirm()}
          >
            {busy ? 'Anulando…' : 'Anular'}
          </PillButton>
        </>
      }
    >
      <div className={styles.dialogBody}>
        <p className={styles.hint}>
          El aviso seguirá en el historial, tachado, y ya no contará como último aviso.
        </p>
        <label className={styles.field}>
          <span className={styles.label}>Motivo</span>
          <textarea
            className={styles.message}
            value={reason}
            maxLength={500}
            autoFocus
            placeholder="Ej.: no se llegó a enviar en WhatsApp"
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  )
}
