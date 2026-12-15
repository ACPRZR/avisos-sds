import { LocalSettingsSchema } from '@shared/domain/schemas'
import type { LocalSettings } from '@shared/domain/types'
import { readJson, writeJsonAtomic } from './shared-store'

/**
 * Ajustes de esta PC (T018, plan §4.4): `userData/local-settings.json`. No se comparten.
 * Si el archivo falta o está dañado, se usan los valores por defecto.
 */
export class LocalSettingsStore {
  private value: LocalSettings = LocalSettingsSchema.parse({})

  constructor(private readonly file: string) {}

  get current(): LocalSettings {
    return this.value
  }

  async load(): Promise<LocalSettings> {
    try {
      this.value = await readJson(this.file, LocalSettingsSchema)
    } catch {
      this.value = LocalSettingsSchema.parse({})
    }
    return this.value
  }

  async update(patch: Partial<LocalSettings>): Promise<LocalSettings> {
    const next = LocalSettingsSchema.parse({ ...this.value, ...patch })
    await writeJsonAtomic(this.file, next)
    this.value = next
    return next
  }
}
