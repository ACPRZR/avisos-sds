import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAppStore } from '@renderer/store/app-store'

/** Ruta solo para admin (US1-4). Es ayuda visual: el permiso real lo verifica el main (FR-072). */
export function AdminOnly({ children }: { children: ReactNode }): React.JSX.Element {
  const role = useAppStore((s) => s.state?.me.role)
  if (role !== 'admin') return <Navigate to="/" replace />
  return <>{children}</>
}
