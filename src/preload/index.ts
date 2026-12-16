import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron'
import { IPC, type BridgeApi } from '@shared/ipc-contract'
import type { AppState } from '@shared/domain/types'

/**
 * Puente mínimo y tipado (T021, plan §2.3). Expone solo las funciones del contrato:
 * nunca `ipcRenderer` ni APIs de Node. Corre en sandbox: solo importa `electron` y
 * constantes locales (nada de paquetes como zod).
 */

function invoke<T>(channel: string, ...args: unknown[]): Promise<T> {
  return ipcRenderer.invoke(channel, ...args)
}

const api: BridgeApi = {
  setup: {
    status: () => invoke(IPC.setup.status),
    chooseFolder: () => invoke(IPC.setup.chooseFolder),
    createSpace: (folder, displayName) => invoke(IPC.setup.createSpace, folder, displayName),
    joinSpace: (folder, displayName) => invoke(IPC.setup.joinSpace, folder, displayName)
  },
  state: {
    get: () => invoke(IPC.state.get),
    onChange: (cb) => {
      const listener = (_event: IpcRendererEvent, state: AppState): void => cb(state)
      ipcRenderer.on(IPC.state.changed, listener)
      return () => {
        ipcRenderer.removeListener(IPC.state.changed, listener)
      }
    }
  },
  profile: {
    get: () => invoke(IPC.profile.get),
    save: (profile) => invoke(IPC.profile.save, profile)
  },
  reports: {
    pickAndPreview: (cutoffDate) => invoke(IPC.reports.pickAndPreview, cutoffDate),
    previewPath: (path, cutoffDate) => invoke(IPC.reports.previewPath, path, cutoffDate),
    recompute: (previewId, cutoffDate) => invoke(IPC.reports.recompute, previewId, cutoffDate),
    publish: (previewId) => invoke(IPC.reports.publish, previewId),
    discard: (previewId) => invoke(IPC.reports.discard, previewId),
    dbStatus: () => invoke(IPC.reports.dbStatus),
    dbConfigure: (connection) => invoke(IPC.reports.dbConfigure, connection),
    previewDatabase: (cutoffId, cutoffDate) =>
      invoke(IPC.reports.previewDatabase, cutoffId, cutoffDate)
  },
  focus: {
    get: (code, scope) => invoke(IPC.focus.get, code, scope),
    search: (query) => invoke(IPC.focus.search, query),
    participant: (code, participantId) => invoke(IPC.focus.participant, code, participantId)
  },
  notices: {
    preview: (fcpCode, opts) => invoke(IPC.notices.preview, fcpCode, opts),
    send: (input) => invoke(IPC.notices.send, input),
    void: (noticeId, reason) => invoke(IPC.notices.void, noticeId, reason)
  },
  contacts: {
    update: (fcpCode, contactName, phone) =>
      invoke(IPC.contacts.update, fcpCode, contactName, phone)
  },
  notes: {
    add: (fcpCode, text) => invoke(IPC.notes.add, fcpCode, text)
  },
  config: {
    saveSettings: (settings, expectedRev) => invoke(IPC.config.saveSettings, settings, expectedRev),
    saveTemplates: (templates, expectedRev) =>
      invoke(IPC.config.saveTemplates, templates, expectedRev),
    saveUsers: (users, expectedRev) => invoke(IPC.config.saveUsers, users, expectedRev),
    setLocal: (patch) => invoke(IPC.config.setLocal, patch)
  },
  exports: {
    pendings: (input) => invoke(IPC.exports.pendings, input)
  },
  ui: {
    dimWindowControls: (dimmed) => invoke(IPC.ui.dimWindowControls, dimmed)
  },
  files: {
    // Con contextIsolation, File.path ya no existe: la ruta se obtiene aquí, en el preload.
    pathForFile: (file) => webUtils.getPathForFile(file)
  }
}

contextBridge.exposeInMainWorld('api', api)
