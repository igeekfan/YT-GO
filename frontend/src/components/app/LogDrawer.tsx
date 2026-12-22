import {useRef, useState} from 'react'
import {X} from 'lucide-react'
import {toast} from 'sonner'
import {useStoredHeight} from '../../hooks/useStoredHeight'
import {useI18n} from '../../i18n/context'
import {copyText} from '../../lib/clipboard'
import {formatLogEntry, type ConsoleLogEntry} from '../../lib/consoleLog'
import ConsoleLog from '../ConsoleLog'
import ResizeHandle from '../ResizeHandle'
import {Button} from '@/components/ui/button'
import {SegmentedControl} from '@/components/ui/segmented-control'

const FILTERS = [
    {value: 'all', label: 'downloads.filterAll'},
    {value: 'warning', label: 'logs.warnings'},
    {value: 'error', label: 'logs.errors'},
] as const
type LogFilter = (typeof FILTERS)[number]['value']

interface Props {
    logs: ConsoleLogEntry[]
    onClear: () => void
    onClose: () => void
}

export default function LogDrawer({logs, onClear, onClose}: Props) {
    const {t} = useI18n()
    const drawer = useRef<HTMLElement>(null)
    const [height, setHeight] = useStoredHeight('YT-GO-log-height')
    const [filter, setFilter] = useState<LogFilter>('all')
    const visible = filter === 'all' ? logs : logs.filter(entry => entry.level === filter)

    const copy = async () => {
        try {
            await copyText(visible.map(formatLogEntry).join('\n'))
            toast.success(t('action.copied'))
        } catch {
            toast.error(t('toast.copyFail'))
        }
    }

    return (
        <section ref={drawer} aria-label={t('nav.logs')} style={{height: height ?? undefined}}
            className="flex h-[40%] max-h-[80%] min-h-40 shrink-0 flex-col border-t bg-card"
            onKeyDown={event => { if (event.key === 'Escape') onClose() }}>
            <ResizeHandle label={t('logs.resize')} target={drawer} edge="top" min={160}
                getMax={() => (drawer.current?.parentElement?.clientHeight ?? 0) * 0.8} onResize={setHeight} />
            <div className="flex items-center gap-1 border-b pb-2 pl-3 pr-2 md:pl-4">
                <h2 className="mr-2 text-sm font-semibold max-md:hidden">{t('nav.logs')}</h2>
                <SegmentedControl<LogFilter> label={t('logs.filter')} value={filter} onChange={setFilter}
                    options={FILTERS.map(({value, label}) => ({value, label: t(label)}))} />
                <span className="flex-1" />
                <Button variant="ghost" size="sm" className="max-md:hidden" disabled={visible.length === 0} onClick={() => void copy()}>{t('action.copy')}</Button>
                <Button variant="ghost" size="sm" disabled={logs.length === 0} onClick={onClear}>{t('console.clear')}</Button>
                <Button variant="ghost" size="icon" onClick={onClose} aria-label={t('logs.close')}><X className="size-4" aria-hidden="true" /></Button>
            </div>
            {visible.length > 0
                ? <ConsoleLog entries={visible} showTask className="min-h-0 flex-1" />
                : <p className="p-6 text-center text-sm text-muted-foreground">{t('downloads.noLogs')}</p>}
        </section>
    )
}
