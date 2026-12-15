import { useState } from 'react'
import type { Role, UserEntry } from '@shared/domain/types'
import { PillButton } from '@renderer/components/PillButton'
import { api } from '@renderer/lib/api'
import { timeAgo } from '@renderer/lib/format'
import { useAppStore } from '@renderer/store/app-store'
import { useSave } from './useSave'
import styles from './Settings.module.css'

/**
 * Usuarios (US8, T066): las personas que aparecen en users.json o en events/ (cada PC que usó la
 * app). El admin decide quién es admin o gestor y quién está activo. Siempre queda un admin activo.
 */
export function UsersEditor(): React.JSX.Element | null {
  const state = useAppStore((s) => s.state)
  const [draft, setDraft] = useState<UserEntry[] | null>(null)
  const { busy, error, save } = useSave(() => setDraft(null))
  if (!state) return null

  // Personas detectadas en los eventos que todavía no están en users.json: gestor y activas.
  const base: UserEntry[] = [
    ...state.users,
    ...state.knownUsers
      .filter((k) => !state.users.some((u) => u.username === k.username))
      .map((k) => ({
        username: k.username,
        displayName: k.displayName,
        role: 'gestor' as Role,
        active: true
      }))
  ]
  const rows = draft ?? base
  const lastSeen = new Map(state.knownUsers.map((k) => [k.username, k.lastSeenAt]))
  const set = (username: string, patch: Partial<UserEntry>): void =>
    setDraft(rows.map((u) => (u.username === username ? { ...u, ...patch } : u)))
  const admins = rows.filter((u) => u.role === 'admin' && u.active).length
  const meStaysAdmin = rows.some(
    (u) => u.username === state.me.username && u.role === 'admin' && u.active
  )

  return (
    <div className={styles.content}>
      <p className={styles.hint}>
        Aparece cada persona que ya usó la app. Los admin cargan reportes y cambian la
        configuración; los gestores ven y avisan.
      </p>
      <table className={styles.table}>
        <thead>
          <tr>
            <th scope="col">Persona</th>
            <th scope="col">Usuario</th>
            <th scope="col">Última actividad</th>
            <th scope="col">Rol</th>
            <th scope="col">Activa</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((u) => (
            <tr key={u.username}>
              <td>{u.displayName}</td>
              <td className={styles.mono}>{u.username}</td>
              <td className={styles.mono}>{timeAgo(lastSeen.get(u.username) ?? null)}</td>
              <td>
                <select
                  className={styles.select}
                  aria-label={`Rol de ${u.displayName}`}
                  value={u.role}
                  onChange={(e) => set(u.username, { role: e.target.value as Role })}
                >
                  <option value="admin">Admin</option>
                  <option value="gestor">Gestor</option>
                </select>
              </td>
              <td>
                <input
                  type="checkbox"
                  aria-label={`${u.displayName} activa`}
                  checked={u.active}
                  onChange={(e) => set(u.username, { active: e.target.checked })}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {admins === 0 && (
        <p className={styles.error} role="alert">
          Tiene que quedar al menos un admin activo.
        </p>
      )}
      {admins > 0 && !meStaysAdmin && (
        <p className={styles.hint}>
          Si guardas así dejarás de ser admin y ya no verás esta sección.
        </p>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <div className={styles.actions}>
        {draft && <PillButton onClick={() => setDraft(null)}>Descartar cambios</PillButton>}
        <PillButton
          variant="primary"
          disabled={!draft || busy || admins === 0}
          onClick={() =>
            void save(async () => {
              await api.config.saveUsers(rows, state.revs.users)
              setDraft(null)
            }, 'Usuarios guardados')
          }
        >
          {busy ? 'Guardando…' : 'Guardar usuarios'}
        </PillButton>
      </div>
    </div>
  )
}
