import { app, BrowserWindow } from 'electron'
import { join, resolve } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { APP_ID, APP_NAME } from '@shared/constants'
import { IPC } from '@shared/ipc-contract'
import type { AppState } from '@shared/domain/types'
import { AppContext } from './context'
import { registerIpc } from './ipc'
import {
  dimWindowControls,
  TITLEBAR_HEIGHT,
  TITLEBAR_OVERLAY_BG,
  TITLEBAR_SYMBOLS
} from './window-controls'
import { applyAppSecurity } from './security'
import { resolveIdentity } from './services/identity'
import { createLogger } from './services/logger'

// Solo en desarrollo (app sin empaquetar): simular varios usuarios en la misma PC (T018).
// INDICADORES_USERDATA separa los ajustes locales; INDICADORES_USER / _MACHINE cambian la identidad.
const DEV_OVERRIDES = !app.isPackaged
if (DEV_OVERRIDES && process.env['INDICADORES_USERDATA']) {
  app.setPath('userData', resolve(process.env['INDICADORES_USERDATA']))
}

// Interfaz en español de Perú en cualquier PC (FR-080): fechas día/mes/año en los campos de fecha.
app.commandLine.appendSwitch('lang', 'es-PE')

// La ventana nativa necesita colores literales. Deben coincidir con tokens.css (plan §9.9):
// --bg-0 = #000000 (fondo, evita el destello blanco). Los de los botones de Windows están en
// window-controls.ts.
const WINDOW_BG = '#000000'

/** Registro técnico en userData/logs: solo códigos y valores seguros, nunca datos personales (FR-091, T073). */
const log = createLogger(join(app.getPath('userData'), 'logs'), { echo: is.dev })

// Un error no previsto en el main queda registrado (solo su tipo, nunca el mensaje: puede traer rutas o datos).
process.on('uncaughtException', (e) => log('uncaught_exception', { name: e.name }))
process.on('unhandledRejection', (e) =>
  log('unhandled_rejection', { name: e instanceof Error ? e.name : typeof e })
)

function broadcast(state: AppState): void {
  for (const win of BrowserWindow.getAllWindows()) win.webContents.send(IPC.state.changed, state)
}

function createWindow(title: string): void {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1280,
    minHeight: 800,
    show: false,
    title,
    backgroundColor: WINDOW_BG,
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: TITLEBAR_OVERLAY_BG,
      symbolColor: TITLEBAR_SYMBOLS,
      height: TITLEBAR_HEIGHT
    },
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      spellcheck: false
    }
  })

  // Si la página se recarga con un diálogo abierto, los botones de Windows vuelven a su color.
  win.webContents.on('did-finish-load', () => dimWindowControls(false))

  // El título de la página no reemplaza al de la ventana (en desarrollo muestra quién es).
  win.on('page-title-updated', (event) => event.preventDefault())

  // Se muestra recién cuando el contenido está listo, ya maximizada (plan §9.9).
  win.once('ready-to-show', () => {
    win.maximize()
    win.show()
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(async () => {
  electronApp.setAppUserModelId(APP_ID)
  applyAppSecurity()

  // F12 abre DevTools solo en desarrollo; Ctrl+R se ignora en producción.
  app.on('browser-window-created', (_event, window) => optimizer.watchWindowShortcuts(window))

  const identity = resolveIdentity({ allowDevOverrides: DEV_OVERRIDES })
  const ctx = new AppContext({
    identity,
    appVersion: app.getVersion(),
    localSettingsFile: join(app.getPath('userData'), 'local-settings.json'),
    allowDevOverrides: DEV_OVERRIDES,
    broadcast,
    log
  })
  await ctx.init()
  registerIpc(ctx)

  app.on('before-quit', () => void ctx.stop())

  createWindow(DEV_OVERRIDES ? `${APP_NAME} — ${identity.username}@${identity.machine}` : APP_NAME)
})

// Solo Windows (spec §11): al cerrar la última ventana, la app termina.
app.on('window-all-closed', () => app.quit())
