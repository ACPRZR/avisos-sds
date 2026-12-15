import { app, BrowserWindow, dialog } from 'electron'
import { writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import * as XLSX from 'xlsx'
import { z } from 'zod'
import { pendingRows, progressRows, type Row } from '@shared/domain/export-rows'
import { FcpCodeSchema, IndicatorIdSchema } from '@shared/domain/schemas'
import { AppError } from '@shared/errors'
import { IPC } from '@shared/ipc-contract'
import type { AppContext } from '../context'
import type { Register } from './index'

/**
 * Handler `exports.pendings` (US9, T070): arma un .xlsx con las hojas "Pendientes" y "Avance"
 * de lo que la persona está viendo y le pregunta dónde guardarlo. Cualquier rol.
 */

function sheet(rows: Row[], empty: string): XLSX.WorkSheet {
  const ws = rows.length > 0 ? XLSX.utils.json_to_sheet(rows) : XLSX.utils.aoa_to_sheet([[empty]])
  const headers = rows.length > 0 ? Object.keys(rows[0]) : [empty]
  ws['!cols'] = headers.map((h) => ({
    wch: Math.min(
      40,
      Math.max(h.length, ...rows.slice(0, 200).map((r) => String(r[h] ?? '').length)) + 2
    )
  }))
  return ws
}

export function registerExports(ctx: AppContext, register: Register): void {
  register(
    IPC.exports.pendings,
    z.tuple([
      z.object({
        fcpCodes: z.union([z.array(FcpCodeSchema).max(2000), z.literal('all')]),
        indicators: z.union([z.array(IndicatorIdSchema).max(20), z.literal('all')])
      })
    ]),
    async ([filter]): Promise<string | null> => {
      const state = ctx.state
      if (!state?.current) throw new AppError('not_found', 'Todavía no hay un reporte publicado.')
      const snapshot = await ctx.snapshot(state.current.id)

      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(
        wb,
        sheet(pendingRows(state, snapshot.pendings, filter), 'Sin casos fuera de zona'),
        'Pendientes'
      )
      XLSX.utils.book_append_sheet(
        wb,
        sheet(progressRows(state, filter), 'Todavía no hay avisos'),
        'Avance'
      )

      const day = state.current.cutoffDate ?? state.current.loadedAt.slice(0, 10)
      // Solo desarrollo: permite automatizar la prueba sin el diálogo nativo.
      const devFile = ctx.deps.allowDevOverrides ? process.env['INDICADORES_SAVE_FILE'] : undefined
      let file = devFile
      if (!file) {
        const options: Electron.SaveDialogOptions = {
          title: 'Guardar pendientes en Excel',
          defaultPath: join(app.getPath('documents'), `Indicadores ${day}.xlsx`),
          filters: [{ name: 'Excel', extensions: ['xlsx'] }]
        }
        const win = BrowserWindow.getFocusedWindow()
        const result = win
          ? await dialog.showSaveDialog(win, options)
          : await dialog.showSaveDialog(options)
        if (result.canceled || !result.filePath) return null
        file = result.filePath
      }
      try {
        await writeFile(file, XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Uint8Array)
      } catch {
        throw new AppError(
          'invalid_input',
          'No se pudo guardar el archivo. ¿Está abierto en Excel? Ciérralo y vuelve a intentar.'
        )
      }
      return basename(file)
    }
  )
}
