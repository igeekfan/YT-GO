import {useRef, useState, type CSSProperties} from 'react'
import {ArrowLeft, CircleAlert, X} from 'lucide-react'
import {toast} from 'sonner'
import {useStoredHeight} from '../../hooks/useStoredHeight'
import {useI18n} from '../../i18n/context'
import {backendMode, DownloadFile, OpenFile, OpenFolder} from '../../lib/backend'
import {copyText} from '../../lib/clipboard'
import {formatLogEntry, type ConsoleLogEntry} from '../../lib/consoleLog'
import {isFolderDenied, toastError} from '../../lib/errorMessage'
import {isActiveTask, isRetryableTask, type TaskAction} from '../../lib/tasks'
import {useAppShell} from '../../lib/view'
import type {DownloadTask} from '../../types'
import ConsoleLog from '../ConsoleLog'
import ErrorDetails from '../ErrorDetails'
import ResizeHandle from '../ResizeHandle'
import {describeQuality, describeTask, getTaskError, STATUS_VARIANT} from './taskText'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Progress} from '@/components/ui/progress'
import {cn} from '@/lib/utils'

// Keeps the title in view above a tall log. The class below uses the same 10rem.
const DETAILS_MIN_HEIGHT = 160

interface Props {
    task: DownloadTask
    logs: ConsoleLogEntry[]
    busy: boolean
    hasFixedDir: boolean
    onEdit: () => void
    onAction: (action: TaskAction) => void
    onClose: () => void
}

export default function TaskDetails({task, logs, busy, hasFixedDir, onEdit, onAction, onClose}: Props) {
    const {t} = useI18n()
    const {navigate} = useAppShell()
    const [savingFile, setSavingFile] = useState(false)
    const log = useRef<HTMLDivElement>(null)
    const [logHeight, setLogHeight] = useStoredHeight('YT-GO-task-log-height')
    const active = isActiveTask(task)
    const completed = task.status === 'completed'
    const needsCookies = task.status === 'error' && /cookie/i.test(task.error ?? '')
    const folderDenied = task.status === 'error' && !hasFixedDir && isFolderDenied(task.error ?? '')

    const open = (action: Promise<unknown>) => { action.catch(error => toastError(t('toast.openFail'), error)) }

    const saveFile = async () => {
        setSavingFile(true)
        try { await DownloadFile(task.id) }
        catch (error) { toastError(t('toast.openFail'), error) }
        finally { setSavingFile(false) }
    }

    const copyLogs = async () => {
        try {
            await copyText(logs.map(formatLogEntry).join('\n'))
            toast.success(t('action.copied'))
        } catch {
            toast.error(t('toast.copyFail'))
        }
    }

    const facts = [
        ['settings.quality.short', describeQuality(task.quality, t)],
        ['tasks.size', task.size],
        ['outputDir.label', task.outputPath || task.outputDir],
    ].filter(([, value]) => value)

    // On wide windows the details fill the visible height beside the list and stay in place while it scrolls.
    return (
        <section aria-label={t('tasks.details')}
            className="flex min-w-0 flex-col overflow-hidden rounded-xl border bg-card lg:sticky lg:top-2 lg:h-[max(30rem,calc(100cqh-5.25rem))]">
            <div className="flex shrink-0 items-start gap-2 py-3.5 pl-4 pr-2.5 max-lg:pl-2">
                <Button variant="ghost" size="icon" className="lg:hidden" onClick={onClose} aria-label={t('tasks.back')}>
                    <ArrowLeft className="size-4.5" aria-hidden="true" />
                </Button>
                <div className="min-w-0 flex-1">
                    <Badge variant={STATUS_VARIANT[task.status] ?? 'outline'}>{t(`status.${task.status}`)}</Badge>
                    <h2 className="mt-1.5 text-base font-semibold leading-snug [overflow-wrap:anywhere]">{task.title || task.url}</h2>
                </div>
                <Button variant="ghost" size="icon" className="max-lg:hidden" onClick={onClose} aria-label={t('action.close')}>
                    <X className="size-4" aria-hidden="true" />
                </Button>
            </div>
            <div className="space-y-3.5 overflow-y-auto px-4 pb-4 lg:min-h-0">
                {active && (
                    <div>
                        <Progress value={task.progress || 0} aria-label={t('downloads.progress')} className="mb-1.5 h-1.5" />
                        <p className="text-[13px] tabular-nums text-muted-foreground">{describeTask(task, t)}</p>
                    </div>
                )}
                {task.status === 'error' && task.error && (
                    <div className="flex gap-2.5 rounded-lg bg-destructive/8 px-3 py-2.5 text-destructive">
                        <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                        <div className="min-w-0 flex-1"><ErrorDetails full message={getTaskError(task, t)} /></div>
                    </div>
                )}
                <div className="flex flex-wrap gap-2">
                    {needsCookies && <Button onClick={() => navigate('network')}>{t('error.cookieSettings')}</Button>}
                    {isRetryableTask(task) && (
                        <Button variant={needsCookies ? 'outline' : 'default'} disabled={busy} onClick={onEdit}>
                            {t(folderDenied ? 'error.changeFolder' : 'tasks.editRetry')}
                        </Button>
                    )}
                    {active && <Button variant="outline" disabled={busy} onClick={() => onAction('cancel')}>{t('tasks.cancel')}</Button>}
                    {completed && (backendMode === 'desktop' ? (
                        <>
                            <Button onClick={() => open(OpenFile(task.outputPath!))}>{t('action.open')}</Button>
                            <Button variant="outline" onClick={() => open(OpenFolder(task.outputPath || task.outputDir))}>{t('action.openFolder')}</Button>
                        </>
                    ) : <Button disabled={savingFile} onClick={() => void saveFile()}>{t('action.download')}</Button>)}
                    {!active && (
                        <>
                            <Button variant="outline" disabled={busy} onClick={() => onAction('retry')}>{t(completed ? 'action.redownload' : 'action.retry')}</Button>
                            <Button variant="ghost" className="text-destructive hover:text-destructive" disabled={busy} onClick={() => onAction('remove')}>
                                {t('action.removeRecord')}
                            </Button>
                        </>
                    )}
                </div>
                <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[13px]">
                    {facts.map(([label, value]) => (
                        <div key={label} className="contents">
                            <dt className="text-muted-foreground">{t(label!)}</dt>
                            <dd className="[overflow-wrap:anywhere]">{value}</dd>
                        </div>
                    ))}
                    <dt className="text-muted-foreground">{t('tasks.link')}</dt>
                    <dd className="[overflow-wrap:anywhere]">
                        <a href={task.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:no-underline">{task.url}</a>
                    </dd>
                </dl>
            </div>
            {/* The log always reaches the bottom. A dragged height only decides how much of the details it may cover. */}
            <div ref={log} style={{'--log-height': logHeight ? `${logHeight}px` : undefined} as CSSProperties}
                className={cn('flex flex-col border-t max-lg:h-[60cqh]', 'lg:grow', logHeight ? 'lg:shrink-0 lg:basis-[min(var(--log-height),calc(100%-10rem))]' : 'lg:min-h-2/5 lg:basis-0')}>
                <ResizeHandle className="max-lg:hidden" label={t('tasks.logResize')} target={log} edge="top" min={120}
                    getMax={() => (log.current?.parentElement?.clientHeight ?? 0) - DETAILS_MIN_HEIGHT} onResize={setLogHeight} />
                <div className="flex min-h-9 shrink-0 items-center pb-1 pl-4 pr-2 max-lg:pt-1">
                    <h3 className="flex-1 text-[13px] font-semibold">{t('tasks.log')}</h3>
                    {logs.length > 0 && <Button variant="ghost" size="sm" onClick={() => void copyLogs()}>{t('action.copy')}</Button>}
                </div>
                {logs.length > 0
                    ? <ConsoleLog entries={logs} stacked className="min-h-0 flex-1 pt-0" />
                    : <p className="px-4 pb-4 text-[13px] text-muted-foreground">{t('downloads.noLogs')}</p>}
            </div>
        </section>
    )
}
