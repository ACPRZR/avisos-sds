import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useViewStore, type Layout } from '@renderer/store/view-store'
import { Pill } from './Pill'

/**
 * Selector "Pila | Círculos" (FR-029): dos vistas de la misma lista de FCP con casos. Está en el
 * mismo lugar de ambas pantallas; cambiar de vista conserva "Mi área / Todas" y el filtro de
 * indicador (viven en view-store). La PC recuerda la última vista abierta.
 */
const OPTIONS: { value: Layout; label: string }[] = [
  { value: 'stack', label: 'Pila' },
  { value: 'grid', label: 'Círculos' }
]

export function ViewSwitch({ current }: { current: Layout }): React.JSX.Element {
  const navigate = useNavigate()
  const setLayout = useViewStore((s) => s.setLayout)

  // La vista que se está mirando es la que la PC recuerda para la próxima vez.
  useEffect(() => setLayout(current), [current, setLayout])

  return (
    <Pill<Layout>
      label="Vista"
      options={OPTIONS}
      value={current}
      onChange={(layout) => navigate(layout === 'grid' ? '/fcps' : '/')}
    />
  )
}
