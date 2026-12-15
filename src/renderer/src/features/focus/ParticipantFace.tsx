import type { CSSProperties } from 'react'
import { INDICATOR_LABELS } from '@shared/domain/indicator-ids'
import type { ParticipantIndicator, ParticipantView } from '@shared/domain/participant'
import { Ring } from '@renderer/components/Ring'
import { cx } from '@renderer/lib/cx'
import { formatDelay } from './detail-columns'
import fs from './Focus.module.css'
import pv from './Participant.module.css'

/**
 * Las piezas de la vista por participante (FR-121, FR-122):
 * - la cara de atrás del centro (ID + anillo de completitud, sin urgencia);
 * - un pétalo por indicador: atrasado, por vencer o al día.
 */

export function ParticipantBack({ view }: { view: ParticipantView | null }): React.JSX.Element {
  const id = view?.participantId ?? ''
  const prefix = id.slice(0, view?.fcpCode.length ?? 0)
  const done = view ? view.clear / Math.max(1, view.total) : 0
  return (
    <div className={pv.back} aria-hidden={!view}>
      {view && (
        <>
          <div className={pv.backRing}>
            <Ring
              value={done}
              tone="calm"
              size="var(--lens-size)"
              thickness={1.5}
              label={`${view.clear} de ${view.total} indicadores al día`}
            />
          </div>
          <div className={pv.backContent}>
            <span className={pv.backPrefix}>{prefix}</span>
            <span className={cx('urgent-code', 'is-live', pv.backId)}>
              {id.slice(prefix.length)}
            </span>
            <span className={pv.backLabel}>
              {view.clear} de {view.total} al día
            </span>
            <span className={pv.backSub}>
              {[
                view.late > 0 && `${view.late} atrasado${view.late === 1 ? '' : 's'}`,
                view.due > 0 && `${view.due} por vencer`
              ]
                .filter(Boolean)
                .join(' · ') || 'todo al día'}
            </span>
          </div>
        </>
      )}
    </div>
  )
}

/** "vence en 12 días" para un atraso negativo (aún en zona); si no, el atraso tal cual. */
function dueText(item: ParticipantIndicator): string {
  const w = item.worst
  if (!w) return 'por vencer'
  if (w.value < 0) return `vence en ${-w.value} ${w.unit === 'days' ? 'días' : 'meses'}`
  return formatDelay(w)
}

const SHARE: Record<ParticipantIndicator['status'], number> = { late: 0.9, due: 0.45, clear: 0.06 }

export function ParticipantPetal({
  item,
  index,
  angle
}: {
  item: ParticipantIndicator
  index: number
  angle: number
}): React.JSX.Element {
  const label = INDICATOR_LABELS[item.id]
  // Como los de la FCP: el pétalo crece desde su punto más cercano al centro.
  const rad = (angle * Math.PI) / 180
  const ox = 50 - 50 * Math.cos(rad)
  const oy = 50 - 50 * Math.sin(rad)
  const text =
    item.status === 'late'
      ? `${label.label}: ${item.count} atrasado${item.count === 1 ? '' : 's'}, el mayor ${formatDelay(item.worst)}`
      : item.status === 'due'
        ? `${label.label}: ${item.count} por vencer`
        : `${label.label}: al día`
  return (
    <div
      className={cx(fs.petal, pv.petal, pv[item.status])}
      style={
        {
          '--a': `${angle}deg`,
          '--pi': index,
          '--ox': `${ox}%`,
          '--oy': `${oy}%`,
          '--share': SHARE[item.status]
        } as CSSProperties
      }
      role="img"
      aria-label={text}
    >
      <span className={fs.petalName}>{label.short}</span>
      <span className={fs.petalNumber}>{item.status === 'clear' ? '✓' : item.count}</span>
      <span className={pv.status}>
        {item.status === 'late' ? 'atrasado' : item.status === 'due' ? 'por vencer' : 'al día'}
      </span>
      {item.status !== 'clear' && (
        <span className={fs.petalMeta}>
          {item.status === 'late' ? `máx ${formatDelay(item.worst)}` : dueText(item)}
        </span>
      )}
    </div>
  )
}
