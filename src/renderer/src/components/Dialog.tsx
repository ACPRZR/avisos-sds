import { useEffect, useId, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { api } from '@renderer/lib/api'
import { cx } from '@renderer/lib/cx'
import { CircleButton } from './CircleButton'
import styles from './Dialog.module.css'

/**
 * Diálogo modal sobre `<dialog>` nativo: atrapa el foco, Esc cierra y el clic afuera también.
 * `side` lo muestra como panel lateral (SidePanel).
 */
/**
 * Diálogos y paneles abiertos. Mientras haya alguno, los botones de Windows se atenúan como el
 * resto de la app detrás del oscurecido (16-dic). Es solo visual: si falla, no pasa nada.
 */
let openDialogs = 0
function trackOpenDialog(delta: 1 | -1): void {
  const wasDimmed = openDialogs > 0
  openDialogs = Math.max(0, openDialogs + delta)
  if (wasDimmed !== openDialogs > 0) api.ui.dimWindowControls(openDialogs > 0).catch(() => {})
}

export type DialogProps = {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  actions?: ReactNode
}

export function Dialog({
  variant = 'center',
  ...props
}: DialogProps & { variant?: 'center' | 'side' }): React.JSX.Element {
  const { open, onClose, title, children, actions } = props
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  useEffect(() => {
    if (!open) return
    trackOpenDialog(1)
    return () => trackOpenDialog(-1)
  }, [open])

  return (
    <dialog
      ref={ref}
      className={cx(styles.dialog, styles[variant])}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose()
      }}
    >
      <div className={styles.inner}>
        <header className={styles.header}>
          <h2 id={titleId} className={styles.title}>
            {title}
          </h2>
          <CircleButton label="Cerrar" icon={<X size={18} />} onClick={onClose} />
        </header>
        <div className={styles.body}>{children}</div>
        {actions && <footer className={styles.footer}>{actions}</footer>}
      </div>
    </dialog>
  )
}
