import { BrowserWindow } from 'electron'

/**
 * Botones de Windows (minimizar, maximizar, cerrar) dibujados sobre la app con `titleBarOverlay`
 * (plan §9.9). La ventana nativa necesita colores literales: replican tokens.css.
 * Mientras hay un diálogo o panel abierto se atenúan, igual que el resto de la app bajo el
 * `--scrim`. No se pueden difuminar (no son parte de la página) y siguen funcionando: es solo
 * visual (16-dic).
 */

/** Sin fondo propio: sobre la foto de bienvenida no aparece un rectángulo negro. */
export const TITLEBAR_OVERLAY_BG = '#00000000'
/** --text-1: se lee sobre la foto y sobre negro. */
export const TITLEBAR_SYMBOLS = '#f4f5f4'
/** --text-1 bajo --scrim (60 % de negro): como todo lo que queda detrás de un diálogo. */
export const TITLEBAR_SYMBOLS_DIMMED = '#626262'
/** --titlebar-h. */
export const TITLEBAR_HEIGHT = 40

export function dimWindowControls(dimmed: boolean): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (win.isDestroyed()) continue
    win.setTitleBarOverlay({
      color: TITLEBAR_OVERLAY_BG,
      symbolColor: dimmed ? TITLEBAR_SYMBOLS_DIMMED : TITLEBAR_SYMBOLS,
      height: TITLEBAR_HEIGHT
    })
  }
}
