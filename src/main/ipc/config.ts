import { z } from 'zod'
import { INDICATOR_IDS } from '@shared/domain/indicator-ids'
import {
  SettingsSchema,
  TemplateSchema,
  TemplatesSchema,
  UserEntrySchema,
  UsersSchema
} from '@shared/domain/schemas'
import { AppError } from '@shared/errors'
import { IPC } from '@shared/ipc-contract'
import type { AppContext } from '../context'
import { readJson, spacePaths, writeJsonAtomic } from '../services/shared-store'
import type { Register } from './index'

/**
 * Handlers `config.*` (T064, US8). Los archivos de config/ los escriben solo los admin.
 * Control de versión: quien guarda manda la `rev` que estaba viendo; si en el disco ya hay otra
 * (otra persona guardó mientras tanto), NO se sobrescribe: se recarga y se pide revisar.
 * `setLocal` es de esta PC y lo puede usar cualquiera.
 */

const rev = z.number().int().min(1)
const SettingsInput = SettingsSchema.pick({
  countryCode: true,
  zones: true,
  urgency: true,
  recentNoticeWarningDays: true,
  enabledIndicators: true
})

export function registerConfig(ctx: AppContext, register: Register): void {
  const paths = (): ReturnType<typeof spacePaths> => {
    if (!ctx.spaceRoot)
      throw new AppError('not_configured', 'Primero configura la carpeta de datos.')
    return spacePaths(ctx.spaceRoot)
  }

  /** Lee la versión en disco, la compara con la esperada y escribe con rev + 1. */
  async function save<S extends z.ZodType<{ rev: number }>>(
    file: string,
    schema: S,
    expectedRev: number,
    body: Record<string, unknown>
  ): Promise<void> {
    // Archivo nuevo o dañado: null, y se escribe una versión válida.
    const currentRev = await readJson(file, schema)
      .then((c) => c.rev)
      .catch(() => null)
    if (currentRev !== null && currentRev !== expectedRev) {
      await ctx.reload()
      throw new AppError(
        'conflict',
        'Otra persona cambió esta configuración mientras la editabas. Ya cargué la versión nueva: revísala y vuelve a guardar.'
      )
    }
    const next = schema.parse({
      v: 1,
      rev: (currentRev ?? expectedRev) + 1,
      updatedBy: ctx.deps.identity.username,
      updatedAt: new Date().toISOString(),
      ...body
    })
    await writeJsonAtomic(file, next)
    await ctx.reload()
  }

  register(
    IPC.config.saveSettings,
    z.tuple([SettingsInput, rev]),
    async ([settings, expectedRev]) => {
      if (settings.enabledIndicators.length === 0)
        throw new AppError('invalid_input', 'Deja activo al menos un indicador.')
      const { urgency } = settings
      if (urgency.weightBreadth + urgency.weightVolume === 0)
        throw new AppError('invalid_input', 'Los dos pesos del puntaje no pueden ser 0.')
      const known = new Set<string>(INDICATOR_IDS)
      if (settings.enabledIndicators.some((id) => !known.has(id)))
        throw new AppError('invalid_input', 'Hay un indicador desconocido.')
      await save(paths().settings, SettingsSchema, expectedRev, settings)
    },
    { admin: true, write: true }
  )

  register(
    IPC.config.saveTemplates,
    z.tuple([z.array(TemplateSchema).min(1).max(30), rev]),
    async ([templates, expectedRev]) => {
      if (new Set(templates.map((t) => t.id)).size !== templates.length)
        throw new AppError('invalid_input', 'Hay dos plantillas con el mismo identificador.')
      const forFcp = templates.filter((t) => t.kind !== 'participant')
      if (forFcp.filter((t) => t.isDefault).length !== 1)
        throw new AppError('invalid_input', 'Marca exactamente una plantilla como la de siempre.')
      // FR-124: una sola plantilla de aviso por participante, que nunca es "la de siempre".
      const forParticipant = templates.filter((t) => t.kind === 'participant')
      if (forParticipant.length !== 1 || forParticipant[0].isDefault)
        throw new AppError('invalid_input', 'Debe haber una plantilla de aviso por participante.')
      await save(paths().templates, TemplatesSchema, expectedRev, { templates })
    },
    { admin: true, write: true }
  )

  register(
    IPC.config.saveUsers,
    z.tuple([z.array(UserEntrySchema).max(200), rev]),
    async ([users, expectedRev]) => {
      if (new Set(users.map((u) => u.username)).size !== users.length)
        throw new AppError('invalid_input', 'Hay un usuario repetido.')
      if (!users.some((u) => u.role === 'admin' && u.active))
        throw new AppError('invalid_input', 'Tiene que quedar al menos un admin activo.')
      await save(paths().users, UsersSchema, expectedRev, { users })
    },
    { admin: true, write: true }
  )

  register(
    IPC.config.setLocal,
    z.tuple([
      z
        .object({
          reduceEffects: z.boolean().optional(),
          networkFolderMode: z.boolean().optional()
        })
        .strict()
        .refine((p) => Object.keys(p).length > 0, 'No hay ningún ajuste para guardar.')
    ]),
    async ([patch]) => {
      const before = ctx.local.current.networkFolderMode
      await ctx.local.update(patch)
      // "Modo carpeta de red" (T052) cambia cómo se vigila la carpeta: el vigilante se vuelve a crear.
      if (patch.networkFolderMode !== undefined && patch.networkFolderMode !== before)
        await ctx.restartWatcher()
      await ctx.reload()
    }
  )
}
