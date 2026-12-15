import { mkdir } from 'node:fs/promises'
import { basename, dirname } from 'node:path'
import { AppError, isAppError } from '@shared/errors'
import { ManifestSchema } from '@shared/domain/schemas'
import {
  defaultManifest,
  defaultSettings,
  defaultTemplates,
  initialUsers
} from '@shared/domain/defaults'
import type { Identity, Manifest } from '@shared/domain/types'
import {
  DATA_DIR_NAME,
  dataRootOf,
  pathExists,
  readJson,
  spacePaths,
  writeJsonAtomic
} from './shared-store'

/** Crear o abrir el espacio de datos (T022, plan §4.1 y §5). */

export type FolderInspection = { folder: string; hasSpace: boolean }

/** Si la persona eligió la propia carpeta `Indicadores-datos`, se usa la carpeta que la contiene. */
export async function inspectFolder(chosen: string): Promise<FolderInspection> {
  const folder =
    basename(chosen).toLowerCase() === DATA_DIR_NAME.toLowerCase() ? dirname(chosen) : chosen
  return { folder, hasSpace: await pathExists(spacePaths(dataRootOf(folder)).manifest) }
}

/**
 * Crea `Indicadores-datos/` con configuración por defecto y al creador como admin (FR-071).
 * El manifest se escribe AL FINAL: un espacio a medio crear no se ve como válido.
 */
export async function createDataSpace(
  folder: string,
  creator: Identity & { displayName: string },
  appVersion: string,
  now: Date = new Date()
): Promise<string> {
  const root = dataRootOf(folder)
  const paths = spacePaths(root)
  if (await pathExists(paths.manifest)) {
    throw new AppError('space_exists', 'Esta carpeta ya tiene un espacio de datos. Elige "Unirse".')
  }
  const stamp = { by: creator.username, at: now.toISOString() }
  await mkdir(paths.reports, { recursive: true })
  await mkdir(paths.events, { recursive: true })
  await writeJsonAtomic(paths.settings, defaultSettings(stamp))
  await writeJsonAtomic(paths.templates, defaultTemplates(stamp))
  await writeJsonAtomic(paths.users, initialUsers(creator, stamp))
  await writeJsonAtomic(paths.manifest, defaultManifest(appVersion, stamp))
  return root
}

/** Abre un espacio existente y valida su manifest. */
export async function openDataSpace(folder: string): Promise<{ root: string; manifest: Manifest }> {
  const root = dataRootOf(folder)
  try {
    const manifest = await readJson(spacePaths(root).manifest, ManifestSchema)
    return { root, manifest }
  } catch (e) {
    if (isAppError(e) && e.code === 'not_found') {
      throw new AppError('space_not_found', 'No encontramos un espacio de datos en esa carpeta.')
    }
    throw new AppError(
      'space_invalid',
      'El espacio de datos de esa carpeta está dañado o es de una versión que esta app no reconoce.'
    )
  }
}
