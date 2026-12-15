import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react'
import { cx } from '@renderer/lib/cx'
import styles from './CircleButton.module.css'

/** Botón circular de 44 px (plan §9.8): `ghost`, `urgent` (relleno rojo) y `calm` (relleno verde). */
type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  /** Texto para lectores de pantalla y tooltip (el botón solo muestra el icono). */
  label: string
  icon: ReactNode
  variant?: 'ghost' | 'urgent' | 'calm'
  ref?: Ref<HTMLButtonElement>
}

export function CircleButton({
  label,
  icon,
  variant = 'ghost',
  className,
  ref,
  ...rest
}: Props): React.JSX.Element {
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={label}
      className={cx(styles.button, styles[variant], className)}
      {...rest}
    >
      {icon}
    </button>
  )
}
