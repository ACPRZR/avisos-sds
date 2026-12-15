import { useState } from 'react'
import { normalizePhone } from '@shared/domain/phone'
import { PillButton } from '@renderer/components/PillButton'
import { SidePanel } from '@renderer/components/SidePanel'
import { api, errorMessage } from '@renderer/lib/api'
import { formatPhone, timeAgo } from '@renderer/lib/format'
import { useAppStore } from '@renderer/store/app-store'
import { toast } from '@renderer/store/toast-store'
import styles from './FcpSidePanel.module.css'

/**
 * Contacto y notas de una FCP (US5: T057, T059), en un panel lateral del Foco.
 * - Contacto: el número se muestra normalizado mientras se escribe; gana el cambio más reciente
 *   y se ve el historial.
 * - Notas: seguimiento libre del equipo, de la más reciente a la más antigua.
 */

type Props = { code: string; onClose: () => void }

export function FcpSidePanel({ code, onClose }: Props): React.JSX.Element {
  const summary = useAppStore((s) => s.state?.fcps.find((f) => f.code === code) ?? null)
  const countryCode = useAppStore((s) => s.state?.settings.countryCode ?? '51')
  const readOnly = useAppStore((s) => s.state?.sync.readOnly ?? false)
  const known = useAppStore((s) => s.state?.knownUsers)
  const nameOf = (username: string): string =>
    known?.find((u) => u.username === username)?.displayName ?? username

  const [name, setName] = useState<string | null>(null)
  const [phone, setPhone] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState<'contact' | 'note' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const contactName = name ?? summary?.contact?.name ?? ''
  const contactPhone = phone ?? summary?.contact?.phone ?? ''
  const normalized = contactPhone.trim() ? normalizePhone(contactPhone, countryCode) : null
  const dirty = name !== null || phone !== null

  const run = async (kind: 'contact' | 'note', action: () => Promise<void>): Promise<void> => {
    setBusy(kind)
    setError(null)
    try {
      await action()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  const saveContact = (): Promise<void> =>
    run('contact', async () => {
      await api.contacts.update(code, contactName.trim(), contactPhone)
      setName(null)
      setPhone(null)
      toast('Contacto guardado', 'calm')
    })

  const addNote = (): Promise<void> =>
    run('note', async () => {
      await api.notes.add(code, note.trim())
      setNote('')
    })

  return (
    <SidePanel open onClose={onClose} title={`${code} · contacto y notas`}>
      <div className={styles.body}>
        <section className={styles.section} aria-labelledby="contact-title">
          <h3 id="contact-title" className={styles.heading}>
            Contacto
          </h3>
          <form
            className={styles.form}
            onSubmit={(e) => {
              e.preventDefault()
              void saveContact()
            }}
          >
            <label className={styles.field}>
              <span className={styles.label}>Nombre</span>
              <input
                className={styles.input}
                value={contactName}
                maxLength={80}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label className={styles.field}>
              <span className={styles.label}>Celular</span>
              <input
                className={styles.input}
                value={contactPhone}
                inputMode="tel"
                placeholder="987 654 321"
                maxLength={30}
                aria-describedby="phone-hint"
                onChange={(e) => setPhone(e.target.value)}
              />
            </label>
            <p id="phone-hint" className={normalized && !normalized.ok ? styles.bad : styles.hint}>
              {!normalized
                ? 'Escribe el celular; el código de país se agrega solo.'
                : normalized.ok
                  ? `Se guardará como ${formatPhone(normalized.phone)}`
                  : normalized.reason}
            </p>
            <div className={styles.actions}>
              <PillButton
                type="submit"
                variant="primary"
                disabled={!dirty || !normalized?.ok || readOnly || busy !== null}
              >
                {busy === 'contact' ? 'Guardando…' : 'Guardar contacto'}
              </PillButton>
            </div>
          </form>

          {(summary?.contactHistory.length ?? 0) > 0 && (
            <details className={styles.history}>
              <summary>Historial de cambios ({summary?.contactHistory.length})</summary>
              <ul className={styles.list}>
                {summary?.contactHistory.map((c) => (
                  <li key={`${c.updatedAt}-${c.phone}`} className={styles.item}>
                    <span>
                      {c.name || 'Sin nombre'} · {formatPhone(c.phone)}
                    </span>
                    <span className={styles.meta}>
                      {nameOf(c.updatedBy)} · {timeAgo(c.updatedAt)}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>

        <section className={styles.section} aria-labelledby="notes-title">
          <h3 id="notes-title" className={styles.heading}>
            Notas ({summary?.notes.length ?? 0})
          </h3>
          <form
            className={styles.form}
            onSubmit={(e) => {
              e.preventDefault()
              void addNote()
            }}
          >
            <textarea
              className={styles.textarea}
              value={note}
              maxLength={2000}
              placeholder="Ej.: la coordinadora pidió más plazo para las cartas"
              aria-label="Nueva nota"
              onChange={(e) => setNote(e.target.value)}
            />
            <div className={styles.actions}>
              <PillButton type="submit" disabled={!note.trim() || readOnly || busy !== null}>
                {busy === 'note' ? 'Guardando…' : 'Agregar nota'}
              </PillButton>
            </div>
          </form>
          <ul className={styles.list}>
            {summary?.notes.map((n) => (
              <li key={n.id} className={styles.note}>
                <span className={styles.meta}>
                  {n.byName} · {timeAgo(n.at)}
                </span>
                <p className={styles.noteText}>{n.text}</p>
              </li>
            ))}
          </ul>
        </section>

        {readOnly && (
          <p className={styles.hint}>Modo solo lectura: actualiza la app para editar.</p>
        )}
        {error && (
          <p className={styles.bad} role="alert">
            {error}
          </p>
        )}
      </div>
    </SidePanel>
  )
}
