import { useState } from 'react'
import { errorCode, errorMessage } from '@renderer/lib/api'
import { toast } from '@renderer/store/toast-store'

/**
 * Guardar en Configuración (US8): estado "guardando", mensaje de error y aviso de éxito.
 * Si el main responde `conflict` (otra persona guardó antes), `onConflict` descarta el borrador:
 * el estado ya trae la versión nueva.
 */
export function useSave(onConflict: () => void): {
  busy: boolean
  error: string | null
  save: (action: () => Promise<void>, success: string) => Promise<void>
} {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async (action: () => Promise<void>, success: string): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      await action()
      toast(success, 'calm')
    } catch (e) {
      if (errorCode(e) === 'conflict') onConflict()
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, save }
}
