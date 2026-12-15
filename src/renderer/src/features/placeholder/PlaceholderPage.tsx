import { useNavigate } from 'react-router-dom'
import { EmptyState } from '@renderer/components/EmptyState'
import { PillButton } from '@renderer/components/PillButton'

/** Pantalla provisional de las rutas que se construyen en fases siguientes. */
type Props = { title: string; phase: number; link?: { to: string; label: string } }

export function PlaceholderPage({ title, phase, link }: Props): React.JSX.Element {
  const navigate = useNavigate()
  return (
    <EmptyState
      title={title}
      description={`Esta pantalla llega en la Fase ${phase}.`}
      action={link && <PillButton onClick={() => navigate(link.to)}>{link.label}</PillButton>}
    />
  )
}
