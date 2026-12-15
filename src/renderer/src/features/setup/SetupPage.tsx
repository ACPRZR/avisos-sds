import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, FolderOpen } from 'lucide-react'
import type { Area } from '@shared/domain/types'
import type { FolderChoice } from '@shared/ipc-contract'
import { Pill } from '@renderer/components/Pill'
import { PillButton } from '@renderer/components/PillButton'
import { ProgressLine } from '@renderer/components/ProgressLine'
import { TitleStrip } from '@renderer/components/layout/TitleStrip'
import { api, errorCode, errorMessage } from '@renderer/lib/api'
import { useAppStore } from '@renderer/store/app-store'
import { toast } from '@renderer/store/toast-store'
import { FcpPicker } from './FcpPicker'
import styles from './SetupPage.module.css'

/**
 * Configuración inicial (T025, US0-1): carpeta → crear o unirse → nombre → Mi área → consejo.
 * Si la app se cerró después de unirse pero antes de elegir el área, retoma en "Mi área".
 */

type Step = 'folder' | 'name' | 'area' | 'tip'
type AreaMode = 'all' | 'pick' | 'later'

const STEPS: Step[] = ['folder', 'name', 'area', 'tip']

export function SetupPage(): React.JSX.Element {
  const navigate = useNavigate()
  const state = useAppStore((s) => s.state)
  const setup = useAppStore((s) => s.setup)

  const [step, setStep] = useState<Step>(() => (state && !state.profile ? 'area' : 'folder'))
  const [choice, setChoice] = useState<FolderChoice | null>(null)
  const [name, setName] = useState('')
  const [areaMode, setAreaMode] = useState<AreaMode>('all')
  const [picked, setPicked] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const run = async (action: () => Promise<void>): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const chooseFolder = (): Promise<void> =>
    run(async () => {
      const result = await api.setup.chooseFolder()
      if (result) setChoice(result)
    })

  const submitName = (e: FormEvent): void => {
    e.preventDefault()
    if (!choice || !name.trim()) return
    void run(async () => {
      const displayName = name.trim()
      if (choice.hasSpace) await api.setup.joinSpace(choice.folder, displayName)
      else await api.setup.createSpace(choice.folder, displayName)
      setStep('area')
    })
  }

  const directory = state?.fcpDirectory ?? []
  const areaOptions: { value: AreaMode; label: string }[] =
    directory.length > 0
      ? [
          { value: 'all', label: 'Todas las FCP' },
          { value: 'pick', label: 'Elegir FCP' },
          { value: 'later', label: 'Elegir después' }
        ]
      : [
          { value: 'all', label: 'Todas las FCP' },
          { value: 'later', label: 'Elegir después' }
        ]

  const saveArea = (): Promise<void> =>
    run(async () => {
      const areaFcpCodes: Area = areaMode === 'all' ? 'all' : areaMode === 'pick' ? picked : []
      const displayName = state?.me.displayName ?? name.trim()
      try {
        await api.profile.save({ displayName, areaFcpCodes })
      } catch (e) {
        // En solo lectura no se puede guardar el perfil, pero se puede seguir.
        if (errorCode(e) !== 'read_only') throw e
        toast('Solo lectura: tu área no se guardó.')
      }
      setStep('tip')
    })

  const stepIndex = STEPS.indexOf(step)

  return (
    <div className={styles.screen}>
      <TitleStrip>Indicadores · Primer uso</TitleStrip>
      <div className={styles.column}>
        <div className={styles.progress}>
          <span>
            Paso {stepIndex + 1} de {STEPS.length}
          </span>
          <ProgressLine
            value={(stepIndex + 1) / STEPS.length}
            label="Avance de la configuración"
            tone="neutral"
          />
        </div>

        {step === 'folder' && (
          <section className={styles.step}>
            <h1 className={styles.title}>Carpeta del equipo</h1>
            <p className={styles.text}>
              Elige la carpeta compartida de OneDrive donde vive, o vivirá, el espacio de datos del
              equipo. Todos deben elegir la misma carpeta.
            </p>
            {setup?.needsJoin && (
              <p className={styles.notice}>
                No encontramos los datos en la carpeta guardada. Puede que se haya movido o que
                OneDrive aún no la sincronice. Elígela de nuevo.
              </p>
            )}
            <div className={styles.actions}>
              <PillButton
                icon={<FolderOpen size={16} />}
                onClick={() => void chooseFolder()}
                disabled={busy}
              >
                Elegir carpeta
              </PillButton>
            </div>
            {choice && (
              <div className={styles.notice}>
                <p className={styles.path}>{choice.folder}</p>
                <p>
                  {choice.hasSpace
                    ? 'Ya hay un espacio de datos aquí: te unirás al equipo.'
                    : 'Aquí no hay datos todavía: se creará un espacio nuevo y quedarás como admin.'}
                </p>
              </div>
            )}
            <div className={styles.actions}>
              <PillButton
                variant="primary"
                disabled={!choice || busy}
                onClick={() => setStep('name')}
              >
                Continuar <ArrowRight size={16} />
              </PillButton>
            </div>
          </section>
        )}

        {step === 'name' && (
          <form className={styles.step} onSubmit={submitName}>
            <h1 className={styles.title}>¿Cómo te llamamos?</h1>
            <p className={styles.text}>
              Así te saludará la app y así te verá el equipo en los avisos.
            </p>
            <input
              className={styles.input}
              aria-label="Tu nombre"
              placeholder="Tu nombre"
              maxLength={60}
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <div className={styles.actions}>
              <PillButton onClick={() => setStep('folder')} disabled={busy}>
                Atrás
              </PillButton>
              <PillButton type="submit" variant="primary" disabled={!name.trim() || busy}>
                {choice?.hasSpace ? 'Unirme' : 'Crear espacio'} <ArrowRight size={16} />
              </PillButton>
            </div>
          </form>
        )}

        {step === 'area' && (
          <section className={styles.step}>
            <h1 className={styles.title}>Mi área</h1>
            <p className={styles.text}>
              Elige las FCP que verás por defecto. Es solo un filtro: siempre podrás cambiar a todas
              las FCP, y editar tu área en Configuración → Mi perfil.
            </p>
            {directory.length === 0 && (
              <p className={styles.notice}>
                Todavía no hay un reporte publicado, así que no hay FCP para elegir.
              </p>
            )}
            <Pill label="Mi área" options={areaOptions} value={areaMode} onChange={setAreaMode} />
            {areaMode === 'pick' && (
              <FcpPicker options={directory} value={picked} onChange={setPicked} />
            )}
            <div className={styles.actions}>
              <PillButton
                variant="primary"
                disabled={busy || (areaMode === 'pick' && picked.length === 0)}
                onClick={() => void saveArea()}
              >
                Guardar <ArrowRight size={16} />
              </PillButton>
            </div>
          </section>
        )}

        {step === 'tip' && (
          <section className={styles.step}>
            <h1 className={styles.title}>Un consejo</h1>
            <p className={styles.text}>
              Para que la app funcione sin conexión y no falte ningún archivo, marca la carpeta
              compartida como «Mantener siempre en este dispositivo»:
            </p>
            <ol className={styles.list}>
              <li>Abre el Explorador de archivos y busca la carpeta del equipo.</li>
              <li>Haz clic derecho → OneDrive → Mantener siempre en este dispositivo.</li>
              <li>Espera a que el ícono muestre un círculo verde con un check.</li>
            </ol>
            <div className={styles.actions}>
              <PillButton
                variant="primary"
                onClick={() => navigate('/bienvenida', { replace: true })}
              >
                Entrar <ArrowRight size={16} />
              </PillButton>
            </div>
          </section>
        )}

        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  )
}
