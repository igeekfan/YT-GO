import {useLayoutEffect, useRef, useState, type ReactNode} from 'react'
import {useI18n} from '../i18n/context'
import type {ConsoleLevel, ConsoleLogEntry} from '../lib/consoleLog'
import {cn} from '@/lib/utils'

const LEVEL_STYLE: Record<ConsoleLevel, {row: string; source: string}> = {
    info: {row: 'border-transparent text-foreground', source: 'text-info'},
    success: {row: 'border-transparent text-success', source: 'text-success'},
    warning: {row: 'border-warning bg-warning/8 text-warning', source: 'text-warning'},
    error: {row: 'border-destructive bg-destructive/8 text-destructive', source: 'text-destructive'},
    command: {row: 'border-transparent text-foreground', source: 'text-command'},
    progress: {row: 'border-transparent text-muted-foreground', source: 'text-info'},
}

const LONG_TEXT_LENGTH = 220
const TOKEN = /(https?:\/\/[^\s"']+|\d+(?:\.\d+)?%|(?<=^|\s)--?[a-zA-Z][\w-]*)/

function highlight(entry: ConsoleLogEntry): ReactNode {
    // A capturing split puts the matches at the odd positions.
    return entry.text.split(TOKEN).map((part, index) => {
        if (index % 2 === 0) return part
        if (part.startsWith('http')) return <span key={index} className="text-info">{part}</span>
        if (part.endsWith('%')) return <span key={index} className="font-semibold text-info">{part}</span>
        return entry.level === 'command' ? <span key={index} className="text-command">{part}</span> : part
    })
}

function ConsoleLine({entry, showTask, stacked}: {entry: ConsoleLogEntry; showTask: boolean; stacked: boolean}) {
    const {t} = useI18n()
    const [expanded, setExpanded] = useState(false)
    const isLong = entry.text.length > LONG_TEXT_LENGTH || entry.text.split('\n').length > 3
    const style = LEVEL_STYLE[entry.level]
    const source = [showTask && entry.taskId && `#${entry.taskId.slice(0, 4)}`, entry.source].filter(Boolean).join(' ')

    return (
        <div className={cn('flex flex-wrap gap-x-3 border-l-2 py-0.5 pl-2.5 pr-3', !stacked && 'sm:grid sm:grid-cols-[5.25rem_8rem_minmax(0,1fr)]', style.row)}>
            <span className="tabular-nums text-muted-foreground">{entry.time}</span>
            <span className={cn('truncate', style.source)} title={source}>{source}</span>
            <div className={cn('min-w-0', stacked ? 'basis-full' : 'max-sm:basis-full')}>
                <div className={cn('whitespace-pre-wrap [overflow-wrap:anywhere]', isLong && !expanded && 'line-clamp-3')}>
                    {entry.level === 'command' && <span className="select-none text-command">$ </span>}
                    {highlight(entry)}
                </div>
                {isLong && (
                    <button type="button" aria-expanded={expanded} onClick={() => setExpanded(current => !current)}
                        className="rounded-sm font-sans text-muted-foreground underline underline-offset-2 hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring max-sm:py-2">
                        {t(expanded ? 'action.collapse' : 'action.expand')}
                    </button>
                )}
            </div>
        </div>
    )
}

export default function ConsoleLog({entries, showTask = false, stacked = false, className}: {
    entries: ConsoleLogEntry[]
    showTask?: boolean
    /** Puts the text below the time and source, for narrow places. */
    stacked?: boolean
    className?: string
}) {
    const containerRef = useRef<HTMLDivElement>(null)
    const followRef = useRef(true)

    // Follow new lines unless the user has scrolled up to read.
    useLayoutEffect(() => {
        const container = containerRef.current
        if (container && followRef.current) container.scrollTop = container.scrollHeight
    }, [entries])

    return (
        <div ref={containerRef} tabIndex={0} role="log" aria-live="off"
            onScroll={event => {
                const {scrollHeight, scrollTop, clientHeight} = event.currentTarget
                followRef.current = scrollHeight - scrollTop - clientHeight < 24
            }}
            className={cn('overflow-y-auto py-2 font-mono text-xs leading-relaxed focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring', className)}>
            {entries.map(entry => <ConsoleLine key={entry.id} entry={entry} showTask={showTask} stacked={stacked} />)}
        </div>
    )
}
