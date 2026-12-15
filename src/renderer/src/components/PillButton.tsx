import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cx } from '@renderer/lib/cx'
import styles from './PillButton.module.css'

/** Botón con forma de píldora para acciones con texto ("Elegir carpeta", "Continuar"). */
type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'ghost'
  icon?: ReactNode
}

export function PillButton({
  variant = 'ghost',
  icon,
  className,
  children,
  ...rest
}: Props): React.JSX.Element {
  return (
    <button type="button" className={cx(styles.pill, styles[variant], className)} {...rest}>
      {icon}
      {children}
    </button>
  )
}
