import { BrowserWindow, dialog } from 'electron'
import { resolve } from 'node:path'
import { z } from 'zod'
import { AppError } from '@shared/errors'
import { DisplayNameSchema } from '@shared/domain/schemas'
import { IPC, type FolderChoice, type SetupStatus } from '@shared/ipc-contract'
import type { AppContext } from '../context'
import { createDataSpace, inspectFolder, openDataSpace } from '../services/data-space'
import type { Register } from './index'

/** Handlers `setup.*` (T022): elegir carpeta, crear o unirse a un espacio de datos. */

const noArgs = z.tuple([])
const folderAndName = z.tuple([z.string().min(1).max(1000), DisplayNameSchema])

function samePath(a: string, b: string): boolean {
  return resolve(a).toLowerCase() === resolve(b).toLowerCase()
}

export function registerSetup(ctx: AppContext, register: Register): void {
  register(IPC.setup.status, noArgs, (): SetupStatus => {
    const dataFolder = ctx.local.current.dataFolder
    return {
      configured: ctx.state !== null,
      dataFolder,
      needsJoin: dataFolder !== null && ctx.state === null,
      appVersion: ctx.deps.appVersion
    }
  })

  register(IPC.setup.chooseFolder, noArgs, async (): Promise<FolderChoice | null> => {
    // Solo desarrollo: permite automatizar la prueba de dos usuarios sin el diálogo nativo.
    const devPick = ctx.deps.allowDevOverrides ? process.env['INDICADORES_PICK_FOLDER'] : undefined
    let chosen = devPick
    if (!chosen) {
      const win = BrowserWindow.getFocusedWindow()
      const options: Electron.OpenDialogOptions = {
        title: 'Elige la carpeta compartida del equipo',
        properties: ['openDirectory', 'createDirectory']
      }
      const result = win
        ? await dialog.showOpenDialog(win, options)
        : await dialog.showOpenDialog(options)
      if (result.canceled || result.filePaths.length === 0) return null
      chosen = result.filePaths[0]
    }
    const inspection = await inspectFolder(chosen)
    ctx.pendingFolder = inspection.folder
    return inspection
  })

  const requireChosen = (folder: string): string => {
    if (!ctx.pendingFolder || !samePath(folder, ctx.pendingFolder)) {
      throw new AppError('folder_not_chosen', 'Elige la carpeta con el botón "Elegir carpeta".')
    }
    return ctx.pendingFolder
  }

  register(IPC.setup.createSpace, folderAndName, async ([folder, displayName]) => {
    const chosen = requireChosen(folder)
    const root = await createDataSpace(
      chosen,
      { ...ctx.deps.identity, displayName },
      ctx.deps.appVersion
    )
    await ctx.local.update({ dataFolder: chosen, displayName })
    await ctx.start(root)
    ctx.pendingFolder = null
  })

  register(IPC.setup.joinSpace, folderAndName, async ([folder, displayName]) => {
    const chosen = requireChosen(folder)
    const { root } = await openDataSpace(chosen)
    await ctx.local.update({ dataFolder: chosen, displayName })
    await ctx.start(root)
    ctx.pendingFolder = null
  })
}
