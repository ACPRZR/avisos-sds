import { AppError } from '@shared/errors'
import type { Api, IpcResult } from '@shared/ipc-contract'

/**
 * Cliente tipado del IPC (T021). Convierte `{ ok: false }` en un `AppError` con mensaje claro,
 * así las pantallas usan try/catch normal.
 */

async function unwrap<T>(pending: Promise<IpcResult<T>>): Promise<T> {
  const result = await pending
  if (result.ok) return result.data
  throw new AppError(result.error.code, result.error.message)
}

const bridge = window.api

export const api: Api = {
  setup: {
    status: () => unwrap(bridge.setup.status()),
    chooseFolder: () => unwrap(bridge.setup.chooseFolder()),
    createSpace: (folder, displayName) => unwrap(bridge.setup.createSpace(folder, displayName)),
    joinSpace: (folder, displayName) => unwrap(bridge.setup.joinSpace(folder, displayName))
  },
  state: {
    get: () => unwrap(bridge.state.get()),
    onChange: (cb) => bridge.state.onChange(cb)
  },
  profile: {
    get: () => unwrap(bridge.profile.get()),
    save: (profile) => unwrap(bridge.profile.save(profile))
  },
  reports: {
    pickAndPreview: (cutoffDate) => unwrap(bridge.reports.pickAndPreview(cutoffDate)),
    previewPath: (path, cutoffDate) => unwrap(bridge.reports.previewPath(path, cutoffDate)),
    recompute: (previewId, cutoffDate) => unwrap(bridge.reports.recompute(previewId, cutoffDate)),
    publish: (previewId) => unwrap(bridge.reports.publish(previewId)),
    discard: (previewId) => unwrap(bridge.reports.discard(previewId)),
    dbStatus: () => unwrap(bridge.reports.dbStatus()),
    dbConfigure: (connection) => unwrap(bridge.reports.dbConfigure(connection)),
    previewDatabase: (cutoffId, cutoffDate) =>
      unwrap(bridge.reports.previewDatabase(cutoffId, cutoffDate))
  },
  focus: {
    get: (code, scope) => unwrap(bridge.focus.get(code, scope)),
    search: (query) => unwrap(bridge.focus.search(query)),
    participant: (code, participantId) => unwrap(bridge.focus.participant(code, participantId))
  },
  notices: {
    preview: (fcpCode, opts) => unwrap(bridge.notices.preview(fcpCode, opts)),
    send: (input) => unwrap(bridge.notices.send(input)),
    void: (noticeId, reason) => unwrap(bridge.notices.void(noticeId, reason))
  },
  contacts: {
    update: (fcpCode, contactName, phone) =>
      unwrap(bridge.contacts.update(fcpCode, contactName, phone))
  },
  notes: {
    add: (fcpCode, text) => unwrap(bridge.notes.add(fcpCode, text))
  },
  config: {
    saveSettings: (settings, expectedRev) =>
      unwrap(bridge.config.saveSettings(settings, expectedRev)),
    saveTemplates: (templates, expectedRev) =>
      unwrap(bridge.config.saveTemplates(templates, expectedRev)),
    saveUsers: (users, expectedRev) => unwrap(bridge.config.saveUsers(users, expectedRev)),
    setLocal: (patch) => unwrap(bridge.config.setLocal(patch))
  },
  exports: {
    pendings: (input) => unwrap(bridge.exports.pendings(input))
  },
  ui: {
    dimWindowControls: (dimmed) => unwrap(bridge.ui.dimWindowControls(dimmed))
  },
  files: {
    pathForFile: (file) => bridge.files.pathForFile(file)
  }
}

/** Mensaje para mostrar a la persona. */
export function errorMessage(e: unknown): string {
  return e instanceof AppError ? e.message : 'Ocurrió un error inesperado. Intenta de nuevo.'
}

export function errorCode(e: unknown): string | null {
  return e instanceof AppError ? e.code : null
}
