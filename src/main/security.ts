import { app, session, type WebContents } from 'electron'

/**
 * Seguridad base de Electron (plan §2.3, tarea T009).
 *
 * - Ninguna ventana nueva: todo `window.open` / `target="_blank"` se niega.
 * - Ninguna navegación fuera de la app: `will-navigate` solo deja pasar el mismo documento.
 * - Sin `<webview>`.
 * - Permisos del navegador (cámara, micrófono, notificaciones…) negados por defecto.
 *
 * `shell.openExternal` NO se usa aquí: solo lo usa `ipc/notices.ts` a través de
 * `services/whatsapp.ts`, que acepta únicamente `https://wa.me/<número>?text=…`.
 */

/** Único permiso permitido: copiar al portapapeles (copiar ID de participantes, T043h). */
const ALLOWED_PERMISSIONS = new Set<string>(['clipboard-sanitized-write'])

/** ¿`target` es el mismo documento que ya está cargado? (recarga en desarrollo o en producción). */
function isSameDocument(target: string, current: string): boolean {
  try {
    const t = new URL(target)
    const c = new URL(current)
    if (t.protocol === 'file:') return c.protocol === 'file:' && t.pathname === c.pathname
    return t.origin === c.origin
  } catch {
    return false
  }
}

function hardenContents(contents: WebContents): void {
  contents.setWindowOpenHandler(() => ({ action: 'deny' }))

  contents.on('will-navigate', (event) => {
    if (!isSameDocument(event.url, contents.getURL())) event.preventDefault()
  })

  contents.on('will-attach-webview', (event) => event.preventDefault())
}

/** Llamar una sola vez, dentro de `app.whenReady()` y antes de crear ventanas. */
export function applyAppSecurity(): void {
  app.on('web-contents-created', (_event, contents) => hardenContents(contents))

  const ses = session.defaultSession
  ses.setPermissionRequestHandler((_wc, permission, callback) =>
    callback(ALLOWED_PERMISSIONS.has(permission))
  )
  ses.setPermissionCheckHandler((_wc, permission) => ALLOWED_PERMISSIONS.has(permission))
}
