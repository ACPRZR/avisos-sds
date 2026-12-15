import type { BridgeApi } from '../shared/ipc-contract'

// Tipo de `window.api` en el renderer. Úsalo a través de `@renderer/lib/api`, que convierte
// los `{ ok: false }` en errores con mensaje claro.
declare global {
  interface Window {
    api: BridgeApi
  }
}

export {}
