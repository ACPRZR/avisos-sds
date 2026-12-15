import { useState } from 'react'
import { INDICATOR_IDS, INDICATOR_LABELS } from '@shared/domain/indicator-ids'
import type { IndicatorId, ZoneRule } from '@shared/domain/types'
import type { SettingsInput } from '@shared/ipc-contract'
import { PillButton } from '@renderer/components/PillButton'
import { api } from '@renderer/lib/api'
import { useAppStore } from '@renderer/store/app-store'
import { useSave } from './useSave'
import styles from './Settings.module.css'

/**
 * Reglas (US8, T067): zona aceptable por indicador, indicadores activos, pesos del puntaje de
 * urgencia, días de advertencia de aviso reciente y código de país. Solo admin.
 */

/** Campos numéricos de cada tipo de regla, con su texto. */
const RULE_FIELDS: Record<ZoneRule['kind'], { key: string; label: string; unit: string }[]> = {
  months_gt: [{ key: 'limit', label: 'Fuera de zona con más de', unit: 'meses' }],
  letter_overdue: [
    { key: 'graceAllowedDays', label: 'Gracia con IBL "Permitido"', unit: 'días' },
    { key: 'graceOtherDays', label: 'Gracia en los demás casos', unit: 'días' }
  ],
  months_since_review: [
    { key: 'limit', label: 'Atraso con más de', unit: 'meses' },
    { key: 'severeLimit', label: 'Atraso excesivo con más de', unit: 'meses' }
  ],
  days_open_gt: [{ key: 'limit', label: 'Fuera de zona con más de', unit: 'días' }]
}

export function RulesEditor(): React.JSX.Element | null {
  const state = useAppStore((s) => s.state)
  const [draft, setDraft] = useState<SettingsInput | null>(null)
  const { busy, error, save } = useSave(() => setDraft(null))
  if (!state) return null

  const s = state.settings
  const value: SettingsInput = draft ?? {
    countryCode: s.countryCode,
    zones: s.zones,
    urgency: s.urgency,
    recentNoticeWarningDays: s.recentNoticeWarningDays,
    enabledIndicators: s.enabledIndicators
  }
  const set = (patch: Partial<SettingsInput>): void => setDraft({ ...value, ...patch })
  const setRule = (id: IndicatorId, key: string, n: number): void => {
    const rule = value.zones[id]
    if (!rule) return
    set({ zones: { ...value.zones, [id]: { ...rule, [key]: n } } })
  }
  const num = (text: string, max: number): number =>
    Math.min(max, Math.max(0, Number(text.replace(/[^\d.]/g, '')) || 0))

  return (
    <div className={styles.content}>
      <div className={styles.card}>
        <h3 className={styles.h2}>Zona aceptable por indicador</h3>
        <div className={styles.rules}>
          {INDICATOR_IDS.map((id) => {
            const rule = value.zones[id]
            const on = value.enabledIndicators.includes(id)
            return (
              <div key={id} className={styles.contents}>
                <label className={styles.check}>
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() =>
                      set({
                        enabledIndicators: on
                          ? value.enabledIndicators.filter((x) => x !== id)
                          : INDICATOR_IDS.filter(
                              (x) => x === id || value.enabledIndicators.includes(x)
                            )
                      })
                    }
                  />
                  {INDICATOR_LABELS[id].label}
                </label>
                <div className={styles.row}>
                  {rule &&
                    RULE_FIELDS[rule.kind].map((f) => (
                      <label key={f.key} className={styles.row}>
                        <span className={styles.label}>{f.label}</span>
                        <input
                          className={`${styles.input} ${styles.number}`}
                          inputMode="numeric"
                          disabled={!on}
                          value={String((rule as Record<string, unknown>)[f.key] ?? '')}
                          onChange={(e) => setRule(id, f.key, num(e.target.value, 3650))}
                        />
                        <span className={styles.label}>{f.unit}</span>
                      </label>
                    ))}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <div className={styles.card}>
        <h3 className={styles.h2}>Puntaje de urgencia</h3>
        <p className={styles.hint}>
          Amplitud = cuántos indicadores tiene fuera de zona; volumen = cuántos casos. Los pesos van
          de 0 a 1.
        </p>
        <div className={styles.row}>
          {(
            [
              ['weightBreadth', 'Peso de la amplitud'],
              ['weightVolume', 'Peso del volumen'],
              ['minIntensity', 'Rojo mínimo']
            ] as const
          ).map(([key, label]) => (
            <label key={key} className={styles.field}>
              <span className={styles.label}>{label}</span>
              <input
                className={`${styles.input} ${styles.number}`}
                inputMode="decimal"
                value={String(value.urgency[key])}
                onChange={(e) =>
                  set({ urgency: { ...value.urgency, [key]: num(e.target.value, 1) } })
                }
              />
            </label>
          ))}
        </div>
      </div>

      <div className={styles.card}>
        <h3 className={styles.h2}>Avisos</h3>
        <div className={styles.row}>
          <label className={styles.field}>
            <span className={styles.label}>Advertir si hubo un aviso en los últimos (días)</span>
            <input
              className={`${styles.input} ${styles.number}`}
              inputMode="numeric"
              value={String(value.recentNoticeWarningDays)}
              onChange={(e) => set({ recentNoticeWarningDays: num(e.target.value, 365) })}
            />
          </label>
          <label className={styles.field}>
            <span className={styles.label}>Código de país</span>
            <input
              className={`${styles.input} ${styles.number}`}
              inputMode="numeric"
              maxLength={4}
              value={value.countryCode}
              onChange={(e) => set({ countryCode: e.target.value.replace(/\D/g, '') })}
            />
          </label>
        </div>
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
          disabled={!draft || busy || !value.countryCode || value.enabledIndicators.length === 0}
          onClick={() =>
            void save(async () => {
              await api.config.saveSettings(value, state.revs.settings)
              setDraft(null)
            }, 'Reglas guardadas')
          }
        >
          {busy ? 'Guardando…' : 'Guardar reglas'}
        </PillButton>
      </div>
    </div>
  )
}
