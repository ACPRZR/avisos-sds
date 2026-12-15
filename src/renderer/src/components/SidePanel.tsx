import { Dialog, type DialogProps } from './Dialog'

/** Panel lateral derecho (plan §9.8): mismo comportamiento que el diálogo, otra forma. */
export function SidePanel(props: DialogProps): React.JSX.Element {
  return <Dialog {...props} variant="side" />
}
