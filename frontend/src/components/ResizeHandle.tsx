import {useRef, type RefObject} from 'react'
import {useI18n} from '../i18n/context'
import {cn} from '@/lib/utils'

const KEY_STEP = 24

interface Props {
    label: string
    /** The element whose height changes. */
    target: RefObject<HTMLElement | null>
    /** The edge of the target that the handle sits on. */
    edge: 'top' | 'bottom'
    min: number
    getMax: () => number
    onResize: (height: number | null) => void
    className?: string
}

/** Drag or use the arrow keys to change a height. A double click brings the default back. */
export default function ResizeHandle({label, target, edge, min, getMax, onResize, className}: Props) {
    const {t} = useI18n()
    const drag = useRef<{y: number; height: number} | null>(null)
    const direction = edge === 'bottom' ? 1 : -1

    const resizeTo = (height: number) => onResize(Math.round(Math.max(min, Math.min(getMax(), height))))

    return (
        <div role="separator" aria-orientation="horizontal" aria-label={label} title={t('resize.hint')} tabIndex={0}
            onPointerDown={event => {
                if (event.button !== 0 || !target.current) return
                event.currentTarget.setPointerCapture(event.pointerId)
                drag.current = {y: event.clientY, height: target.current.offsetHeight}
            }}
            onPointerMove={event => {
                if (drag.current) resizeTo(drag.current.height + (event.clientY - drag.current.y) * direction)
            }}
            onLostPointerCapture={() => { drag.current = null }}
            onDoubleClick={() => onResize(null)}
            onKeyDown={event => {
                if ((event.key !== 'ArrowUp' && event.key !== 'ArrowDown') || !target.current) return
                event.preventDefault()
                resizeTo(target.current.offsetHeight + (event.key === 'ArrowDown' ? KEY_STEP : -KEY_STEP) * direction)
            }}
            className={cn('group flex h-3 shrink-0 cursor-row-resize touch-none select-none items-center justify-center focus-visible:outline-hidden', className)}>
            <span className="h-1 w-10 rounded-full bg-input transition-colors group-hover:bg-muted-foreground group-focus-visible:bg-foreground group-active:bg-foreground" />
        </div>
    )
}
