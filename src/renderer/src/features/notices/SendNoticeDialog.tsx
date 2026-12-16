import { useEffect, useState } from 'react'
import { Pencil, Send } from 'lucide-react'
import type { NoticePreview } from '@shared/ipc-contract'
import { Dialog } from '@renderer/components/Dialog'
import { Pill } from '@renderer/components/Pill'
import { PillButton } from '@renderer/components/PillButton'
import { api, errorMessage } from '@renderer/lib/api'
import { formatPhone, timeAgo } from '@renderer/lib/format'
import { useAppStore } from '@renderer/store/app-store'
import { toast } from '@renderer/store/toast-store'
import styles from './Notices.module.css'

/**
 * "Enviar aviso" (T048, T049). El main arma el mensaje con la plantilla; la persona puede editarlo.
 * Sin número válido, el formulario de contacto aparece aquí mismo. Confirmar registra el aviso
 * y abre WhatsApp: el envío final lo hace la persona en WhatsApp.
 * Se monta solo mientras está abierto, así cada apertura empieza limpia.
 */

type Props = {
  fcpCode: string
  /** Aviso por FCP: participantes elegidos en el detalle. */
  participantIds?: string[]
  /** Aviso por participante (FR-124), desde la vista por participante. */
  participantId?: string
  onClose: () => void
}

type Loaded = { key: string; preview: NoticePreview | null; error: string | null }

export function SendNoticeDialog({
  fcpCode,
  participantIds,
  participantId,
  onClose
}: Props): React.JSX.Element {
  const allTemplates = useAppStore((s) => s.state?.templates)
  // Solo las plantillas del tipo de aviso que se está armando (FCP o participante).
  const templates = allTemplates?.filter(
    (t) => (t.kind === 'participant') === (participantId !== undefined)
  )
  const readOnly = useAppStore((s) => s.state?.sync.readOnly ?? false)
  const [templateId, setTemplateId] = useState<string | undefined>(undefined)
  const [reload, setReload] = useState(0)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [draft, setDraft] = useState<string | null>(null)
  const [editingContact, setEditingContact] = useState(false)
  const [contactName, setContactName] = useState<string | null>(null)
  const [contactPhone, setContactPhone] = useState<string | null>(null)
  const [busy, setBusy] = useState<'contact' | 'send' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const idsKey = (participantIds ?? []).join('\n')
  const key = `${fcpCode}|${participantId ?? ''}|${templateId ?? ''}|${idsKey}|${reload}`

  useEffect(() => {
    let alive = true
    api.notices
      .preview(fcpCode, {
        templateId,
        participantIds: idsKey ? idsKey.split('\n') : [],
        participantId
      })
      .then((preview) => {
        if (alive) setLoaded({ key, preview, error: null })
      })
      .catch((e: unknown) => {
        if (alive) setLoaded({ key, preview: null, error: errorMessage(e) })
      })
    return () => {
      alive = false
    }
  }, [fcpCode, participantId, templateId, idsKey, key])

  const current = loaded?.key === key ? loaded : null
  const preview = current?.preview ?? null
  const message = draft ?? preview?.message ?? ''
  const showContactForm = !!preview && (editingContact || !preview.phone)
  const name = contactName ?? preview?.contact?.name ?? ''
  const phone = contactPhone ?? preview?.contact?.phone ?? ''

  const saveContact = async (): Promise<void> => {
    setBusy('contact')
    setError(null)
    try {
      await api.contacts.update(fcpCode, name.trim(), phone)
      setEditingContact(false)
      setContactName(null)
      setContactPhone(null)
      setReload((n) => n + 1)
      toast('Contacto guardado', 'calm')
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(null)
    }
  }

  const send = async (): Promise<void> => {
    if (!preview) return
    setBusy('send')
    setError(null)
    try {
      const result = await api.notices.send({
        fcpCode,
        templateId: preview.templateId,
        message: message.trim(),
        ...(participantId ? { participantId } : {})
      })
      toast(
        result.opened
          ? 'Aviso registrado · WhatsApp abierto'
          : 'Aviso registrado, pero WhatsApp no se abrió. Si no lo envías, anúlalo en Avisos.',
        'calm'
      )
      onClose()
    } catch (e) {
      setError(errorMessage(e))
      setBusy(null)
    }
  }

  const canSend =
    !!preview?.phone && !showContactForm && message.trim().length > 0 && !readOnly && !busy

  return (
    <Dialog
      open
      onClose={onClose}
      title={participantId ? `Aviso por ${participantId}` : `Aviso a ${fcpCode}`}
      actions={
        <>
          <PillButton onClick={onClose}>Cancelar</PillButton>
          <PillButton
            variant="primary"
            icon={<Send size={16} />}
            disabled={!canSend}
            onClick={() => void send()}
          >
            {busy === 'send' ? 'Abriendo…' : 'Abrir WhatsApp'}
          </PillButton>
        </>
      }
    >
      <div className={styles.dialogBody}>
        {!current && <p className={styles.hint}>Armando el mensaje…</p>}
        {current?.error && <p className={styles.error}>{current.error}</p>}

        {preview && (
          <>
            {preview.recent && (
              <p className={styles.warning} role="status">
                {preview.recent.byName} ya envió un aviso{' '}
                {participantId ? 'por este participante' : 'a esta FCP'}{' '}
                {timeAgo(preview.recent.at)}. Revisa antes de enviar otro.
              </p>
            )}

            {showContactForm ? (
              <form
                className={styles.contactForm}
                onSubmit={(e) => {
                  e.preventDefault()
                  void saveContact()
                }}
              >
                <p className={styles.hint}>
                  {preview.phoneProblem ?? 'Cambia el contacto de esta FCP.'}
                </p>
                <label className={styles.field}>
                  <span className={styles.label}>Nombre del contacto</span>
                  <input
                    className={styles.input}
                    value={name}
                    maxLength={80}
                    onChange={(e) => setContactName(e.target.value)}
                  />
                </label>
                <label className={styles.field}>
                  <span className={styles.label}>Celular</span>
                  <input
                    className={styles.input}
                    value={phone}
                    inputMode="tel"
                    placeholder="987 654 321"
                    maxLength={30}
                    autoFocus
                    onChange={(e) => setContactPhone(e.target.value)}
                  />
                </label>
                <div className={styles.formActions}>
                  {preview.phone && (
                    <PillButton onClick={() => setEditingContact(false)}>Cancelar</PillButton>
                  )}
                  <PillButton type="submit" disabled={!phone.trim() || readOnly || !!busy}>
                    {busy === 'contact' ? 'Guardando…' : 'Guardar contacto'}
                  </PillButton>
                </div>
              </form>
            ) : (
              <div className={styles.contactLine}>
                <span className={styles.label}>Para</span>
                <span className={styles.contactValue}>
                  {preview.contact?.name || 'Contacto'} · {formatPhone(preview.phone ?? '')}
                </span>
                <PillButton icon={<Pencil size={14} />} onClick={() => setEditingContact(true)}>
                  Cambiar
                </PillButton>
              </div>
            )}

            {templates && templates.length > 1 && (
              <Pill<string>
                label="Plantilla"
                options={templates.map((t) => ({ value: t.id, label: t.name }))}
                value={preview.templateId}
                onChange={(id) => {
                  setTemplateId(id)
                  setDraft(null)
                }}
              />
            )}

            <label className={styles.field}>
              <span className={styles.label}>
                Mensaje · {preview.cases} {preview.cases === 1 ? 'caso' : 'casos'}
                {draft !== null && ' · editado'}
              </span>
              <textarea
                className={styles.message}
                value={message}
                maxLength={4000}
                onChange={(e) => setDraft(e.target.value)}
              />
            </label>
          </>
        )}

        {readOnly && (
          <p className={styles.hint}>Modo solo lectura: actualiza la app para enviar avisos.</p>
        )}
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  )
}
