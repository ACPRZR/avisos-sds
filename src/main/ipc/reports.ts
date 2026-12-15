import { BrowserWindow, dialog } from 'electron'
import { z } from 'zod'
import { AppError } from '@shared/errors'
import { IPC, type ImportPreview } from '@shared/ipc-contract'
import type { ReportMeta, Settings } from '@shared/domain/types'
import type { AppContext } from '../context'
import { ReportImporter } from '../services/report-importer'
import type { Register } from './index'

/** Handlers `reports.*` (T032). Todos son solo para admin; publicar además escribe (bloqueado en solo lectura). */

const optionalIsoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional()
const previewId = z.uuid()

export function registerReports(ctx: AppContext, register: Register): void {
  const importer = new ReportImporter()

  const settings = (): Settings => {
    const state = ctx.state
    if (!state) throw new AppError('not_configured', 'Primero configura la carpeta de datos.')
    return state.settings
  }

  register(
    IPC.reports.pickAndPreview,
    z.tuple([optionalIsoDate]),
    async ([cutoffDate]): Promise<ImportPreview | null> => {
      // Solo desarrollo: permite automatizar la prueba sin el diálogo nativo.
      const devFile = ctx.deps.allowDevOverrides ? process.env['INDICADORES_PICK_FILE'] : undefined
      if (devFile) return importer.previewFile(devFile, settings(), cutoffDate)
      const win = BrowserWindow.getFocusedWindow()
      const options: Electron.OpenDialogOptions = {
        title: 'Elige el Excel Reporte_Indicadores',
        properties: ['openFile'],
        filters: [{ name: 'Excel', extensions: ['xlsx'] }]
      }
      const result = win
        ? await dialog.showOpenDialog(win, options)
        : await dialog.showOpenDialog(options)
      if (result.canceled || result.filePaths.length === 0) return null
      return importer.previewFile(result.filePaths[0], settings(), cutoffDate)
    },
    { admin: true }
  )

  register(
    IPC.reports.previewPath,
    z.tuple([z.string().min(1).max(1000), optionalIsoDate]),
    ([path, cutoffDate]) => importer.previewFile(path, settings(), cutoffDate),
    { admin: true }
  )

  register(
    IPC.reports.recompute,
    z.tuple([previewId, z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]),
    ([id, cutoffDate]) => importer.recompute(id, cutoffDate, settings()),
    { admin: true }
  )

  register(
    IPC.reports.publish,
    z.tuple([previewId]),
    async ([id]): Promise<ReportMeta> => {
      const root = ctx.spaceRoot
      if (!root) throw new AppError('not_configured', 'Primero configura la carpeta de datos.')
      const meta = await importer.publish(id, { root, by: ctx.deps.identity.username })
      await ctx.reload()
      return meta
    },
    { admin: true, write: true }
  )

  register(IPC.reports.discard, z.tuple([previewId]), ([id]) => importer.discard(id), {
    admin: true
  })
}
