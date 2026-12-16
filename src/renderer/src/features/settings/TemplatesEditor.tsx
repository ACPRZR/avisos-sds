import { useMemo, useRef, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { formatReportDate } from '@shared/domain/notice-compose'
import { renderTemplate } from '@shared/domain/template'
import type { IndicatorId, Template } from '@shared/domain/types'
import { PillButton } from '@renderer/components/PillButton'
import { api } from '@renderer/lib/api'
import { useAppStore } from '@renderer/store/app-store'
import { useSave } from './useSave'
import styles from './Settings.module.css'

/**
 * Plantillas de mensaje (US8, T065): nombre, texto, cuál es la de siempre, y vista previa con una
 * FCP real del reporte actual. Las variables se insertan donde está el cursor.
 */

const VARIABLES = [
  ['{contacto}', 'Nombre del contacto'],
  ['{fcp}', 'Código de la FCP'],
  ['{zona}', 'Zona de la FCP'],
  ['{fecha_reporte}', 'Fecha del reporte'],
  ['{total}', 'Casos fuera de zona'],
  ['{detalle}', 'Una línea por indicador'],
  ['{participantes}', 'Participantes elegidos en el detalle'],
  ['{usuario}', 'Tu nombre']
] as const

/** Aviso por participante (FR-124). */
const PARTICIPANT_VARIABLES = [
  ['{participante}', 'ID completo del participante'],
  ['{pendientes_participante}', 'Sus pendientes, con el dato clave de cada uno'],
  ['{fcp}', 'Código de la FCP'],
  ['{zona}', 'Zona de la FCP'],
  ['{contacto}', 'Nombre del contacto'],
  ['{usuario}', 'Tu nombre']
] as const

/** El editor no tiene los pendientes del reporte: la vista previa usa un ejemplo (ID sin dígitos). */
const SAMPLE_PENDINGS = [
  '• Cartas relacionales: 1 en atraso',
  '   – Carta C0000000000: venció el 14 de agosto (120 días de atraso)',
  '• No escribe hace 9 meses',
  '• Regalo por vencer: abierto hace 45 días (Cumpleaños)'
].join('\n')

const newId = (): string => `t-${Date.now().toString(36)}`

export function TemplatesEditor(): React.JSX.Element | null {
  const state = useAppStore((s) => s.state)
  const [draft, setDraft] = useState<Template[] | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [previewCode, setPreviewCode] = useState<string | null>(null)
  const bodyRef = useRef<HTMLTextAreaElement>(null)
  const { busy, error, save } = useSave(() => setDraft(null))

  const withCases = useMemo(
    () => (state?.fcps ?? []).filter((f) => f.total > 0).sort((a, b) => b.total - a.total),
    [state?.fcps]
  )
  if (!state) return null

  const templates = draft ?? state.templates
  const selected = templates.find((t) => t.id === selectedId) ?? templates[0]
  const isParticipant = selected.kind === 'participant'
  const update = (patch: Partial<Template>): void =>
    setDraft(templates.map((t) => (t.id === selected.id ? { ...t, ...patch } : t)))

  const insert = (variable: string): void => {
    const el = bodyRef.current
    const start = el?.selectionStart ?? selected.body.length
    const end = el?.selectionEnd ?? start
    update({ body: selected.body.slice(0, start) + variable + selected.body.slice(end) })
    requestAnimationFrame(() => {
      el?.focus()
      el?.setSelectionRange(start + variable.length, start + variable.length)
    })
  }

  const fcp = withCases.find((f) => f.code === previewCode) ?? withCases[0]
  const enabled = new Set<IndicatorId>(state.settings.enabledIndicators)
  const counts = Object.fromEntries(
    Object.entries(fcp?.outOfZone ?? {}).filter(([id]) => enabled.has(id as IndicatorId))
  )
  const preview = fcp
    ? renderTemplate(selected.body, {
        contacto: fcp.contact?.name || 'equipo',
        fcp: fcp.code,
        zona: fcp.zona,
        fecha_reporte: state.current
          ? formatReportDate(state.current.cutoffDate ?? state.current.loadedAt)
          : '',
        usuario: state.me.displayName,
        counts,
        more: isParticipant
          ? { participante: `${fcp.code}XXXXX`, pendientes_participante: SAMPLE_PENDINGS }
          : undefined
      }).replace(/\n?\{participantes\}/g, '')
    : 'Publica un reporte para ver la vista previa con una FCP real.'

  return (
    <div className={styles.content}>
      <div className={styles.row}>
        <select
          className={styles.select}
          aria-label="Plantilla"
          value={selected.id}
          onChange={(e) => setSelectedId(e.target.value)}
        >
          {templates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
              {t.isDefault ? ' (la de siempre)' : ''}
              {t.kind === 'participant' && !/participante/i.test(t.name)
                ? ' (por participante)'
                : ''}
            </option>
          ))}
        </select>
        <PillButton
          icon={<Plus size={16} />}
          onClick={() => {
            const t = {
              id: newId(),
              name: 'Nueva plantilla',
              body: isParticipant ? '{detalle}' : selected.body,
              isDefault: false
            }
            setDraft([...templates, t])
            setSelectedId(t.id)
          }}
          disabled={templates.length >= 30}
        >
          Nueva
        </PillButton>
        <PillButton
          icon={<Trash2 size={16} />}
          onClick={() => {
            setDraft(templates.filter((t) => t.id !== selected.id))
            setSelectedId(null)
          }}
          disabled={selected.isDefault || isParticipant || templates.length <= 1}
          title={
            selected.isDefault
              ? 'La plantilla de siempre no se puede borrar'
              : isParticipant
                ? 'La plantilla del aviso por participante no se puede borrar'
                : undefined
          }
        >
          Borrar
        </PillButton>
      </div>

      <div className={styles.card}>
        <label className={styles.field}>
          <span className={styles.label}>Nombre</span>
          <input
            className={styles.input}
            value={selected.name}
            maxLength={80}
            onChange={(e) => update({ name: e.target.value })}
          />
        </label>
        {isParticipant ? (
          <p className={styles.hint}>
            Se usa al enviar un aviso desde la vista por participante del Foco.
          </p>
        ) : (
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={selected.isDefault}
              onChange={() =>
                setDraft(
                  templates.map((t) =>
                    t.kind === 'participant' ? t : { ...t, isDefault: t.id === selected.id }
                  )
                )
              }
            />
            Usar esta plantilla por defecto
          </label>
        )}
        <label className={styles.field}>
          <span className={styles.label}>Mensaje</span>
          <textarea
            ref={bodyRef}
            className={styles.textarea}
            value={selected.body}
            maxLength={4000}
            onChange={(e) => update({ body: e.target.value })}
          />
        </label>
        <div className={styles.chips} aria-label="Insertar variable">
          {(isParticipant ? PARTICIPANT_VARIABLES : VARIABLES).map(([v, help]) => (
            <button
              key={v}
              type="button"
              className={styles.chip}
              title={help}
              onClick={() => insert(v)}
            >
              {v}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.card}>
        <div className={styles.row}>
          <span className={styles.h2}>Vista previa con</span>
          <select
            className={styles.select}
            aria-label="FCP para la vista previa"
            value={fcp?.code ?? ''}
            onChange={(e) => setPreviewCode(e.target.value)}
            disabled={withCases.length === 0}
          >
            {withCases.map((f) => (
              <option key={f.code} value={f.code}>
                {f.code} · {f.total} casos
              </option>
            ))}
          </select>
        </div>
        <pre className={styles.preview}>{preview}</pre>
      </div>

      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <div className={styles.actions}>
        {draft && <PillButton onClick={() => setDraft(null)}>Descartar cambios</PillButton>}
        <PillButton
          variant="primary"
          disabled={!draft || busy || templates.some((t) => !t.name.trim() || !t.body.trim())}
          onClick={() =>
            void save(async () => {
              await api.config.saveTemplates(
                templates.map((t) => ({ ...t, name: t.name.trim() })),
                state.revs.templates
              )
              setDraft(null)
            }, 'Plantillas guardadas')
          }
        >
          {busy ? 'Guardando…' : 'Guardar plantillas'}
        </PillButton>
      </div>
    </div>
  )
}
