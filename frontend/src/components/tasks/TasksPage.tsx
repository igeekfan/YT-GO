import {useState} from 'react'
import {Play, Search, X} from 'lucide-react'
import {toast} from 'sonner'
import {useI18n} from '../../i18n/context'
import {ClearCompleted, getWebConfig} from '../../lib/backend'
import type {ConsoleLogEntry} from '../../lib/consoleLog'
import {splitErrorMessage, toastError} from '../../lib/errorMessage'
import {isActiveTask, isRetryableTask, runTaskAction, type TaskAction} from '../../lib/tasks'
import {useAppShell} from '../../lib/view'
import type {DownloadProfile, DownloadTask, Settings} from '../../types'
import PageLayout from '../app/PageLayout'
import EditRetryDialog from './EditRetryDialog'
import TaskDetails from './TaskDetails'
import {describeTask, getTaskError, STATUS_VARIANT} from './taskText'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Checkbox} from '@/components/ui/checkbox'
import {ConfirmDialog} from '@/components/ui/confirm-dialog'
import {InputGroup, InputGroupButton, InputGroupInput} from '@/components/ui/input-group'
import {Progress} from '@/components/ui/progress'
import {SegmentedControl} from '@/components/ui/segmented-control'

const FILTERS = [
    {value: 'all', label: 'downloads.filterAll', matches: () => true},
    {value: 'active', label: 'downloads.filterDownloading', matches: isActiveTask},
    {value: 'completed', label: 'downloads.filterCompleted', matches: (task: DownloadTask) => task.status === 'completed'},
    {value: 'failed', label: 'downloads.filterError', matches: isRetryableTask},
] as const
type StatusFilter = (typeof FILTERS)[number]['value']

const FAILURE_KEYS: Record<TaskAction, string> = {
    retry: 'toast.downloadRetryFail', cancel: 'toast.cancelFail', remove: 'toast.removeFail',
}

interface Props {
    settings: Settings | null
    plans: DownloadProfile[]
    downloads: DownloadTask[]
    logs: Record<string, ConsoleLogEntry[]>
    openTaskId: string | null
    onRemoved: (ids: ReadonlySet<string>) => void
}

export default function TasksPage({settings, plans, downloads, logs, openTaskId, onRemoved}: Props) {
    const {t} = useI18n()
    const {openTask, navigate} = useAppShell()
    const [query, setQuery] = useState('')
    const [filter, setFilter] = useState<StatusFilter>('all')
    const [bulk, setBulk] = useState(false)
    const [checked, setChecked] = useState<ReadonlySet<string>>(new Set())
    const [busy, setBusy] = useState(false)
    const [confirming, setConfirming] = useState<'cancel' | 'remove' | null>(null)
    const [editing, setEditing] = useState<DownloadTask | null>(null)
    const hasFixedDir = getWebConfig()?.hasFixedDir ?? false

    const run = async (action: TaskAction, tasks: DownloadTask[]) => {
        if (busy || tasks.length === 0) return
        setBusy(true)
        const {done, failures} = await runTaskAction(action, tasks)
        setBusy(false)
        setChecked(current => new Set([...current].filter(id => !done.has(id))))
        if (action === 'remove') onRemoved(done)
        if (action === 'retry' && done.size > 0) {
            toast.success(done.size === 1 ? t('toast.downloadQueued') : t('toast.downloadQueuedCount', {count: done.size}))
        }
        if (failures.length > 0) toastError(t(FAILURE_KEYS[action], {count: failures.length}), failures[0])
    }

    const clearFinished = async () => {
        try {
            await ClearCompleted()
            onRemoved(new Set(downloads.filter(task => !isActiveTask(task)).map(task => task.id)))
        } catch (error) {
            toastError(t('toast.removeFail'), error)
        }
    }

    const search = query.trim().toLowerCase()
    const {matches} = FILTERS.find(({value}) => value === filter)!
    const visible = downloads
        .filter(task => matches(task) && (!search || `${task.title}\n${task.url}`.toLowerCase().includes(search)))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    const openedTask = bulk ? undefined : downloads.find(task => task.id === openTaskId)
    const retryable = downloads.filter(isRetryableTask)

    // Hidden rows keep their tick but take no part, so an action touches only what is on screen.
    const picked = visible.filter(task => checked.has(task.id))
    const pickedByAction = {
        retry: picked.filter(isRetryableTask),
        cancel: picked.filter(isActiveTask),
        remove: picked.filter(task => !isActiveTask(task)),
    }
    const allPicked = visible.length > 0 && picked.length === visible.length

    const toggle = (id: string) => setChecked(current => {
        const next = new Set(current)
        if (!next.delete(id)) next.add(id)
        return next
    })
    const switchBulk = (on: boolean) => {
        setBulk(on)
        setChecked(new Set())
    }

    const actions = bulk ? <Button variant="outline" onClick={() => switchBulk(false)}>{t('action.done')}</Button> : downloads.length > 0 && (
        <>
            {retryable.length > 0 && (
                <Button variant="ghost" className="max-md:hidden" disabled={busy} onClick={() => void run('retry', retryable)}>{t('downloads.retryFailed')}</Button>
            )}
            {downloads.some(task => !isActiveTask(task)) && (
                <Button variant="ghost" className="max-md:hidden" onClick={() => void clearFinished()}>{t('downloads.clearCompleted')}</Button>
            )}
            <Button variant="outline" onClick={() => switchBulk(true)}>{t('tasks.bulk')}</Button>
        </>
    )

    return (
        <PageLayout title={t('nav.tasks')} actions={actions} className="max-w-[1680px]">
            {bulk && (
                <div role="toolbar" aria-label={t('tasks.bulk')} className="sticky top-2 z-10 mb-3.5 flex flex-wrap items-center gap-2 rounded-xl border bg-card px-3.5 py-2.5">
                    <span role="status" className="flex-[1_1_6rem] text-sm font-medium">{t('collection.selected', {count: picked.length})}</span>
                    <Button variant="outline" size="sm" className="max-sm:h-10" disabled={visible.length === 0}
                        onClick={() => setChecked(new Set(allPicked ? [] : visible.map(task => task.id)))}>
                        {t(allPicked ? 'collection.selectNone' : 'collection.selectAll')}
                    </Button>
                    <Button variant="outline" size="sm" className="max-sm:h-10" disabled={busy || pickedByAction.retry.length === 0}
                        onClick={() => void run('retry', pickedByAction.retry)}>{t('tasks.retryCount', {count: pickedByAction.retry.length})}</Button>
                    <Button variant="outline" size="sm" className="max-sm:h-10" disabled={busy || pickedByAction.cancel.length === 0}
                        onClick={() => setConfirming('cancel')}>{t('tasks.cancelCount', {count: pickedByAction.cancel.length})}</Button>
                    <Button variant="outline" size="sm" className="text-destructive hover:text-destructive max-sm:h-10" disabled={busy || pickedByAction.remove.length === 0}
                        onClick={() => setConfirming('remove')}>{t('tasks.removeCount', {count: pickedByAction.remove.length})}</Button>
                </div>
            )}
            <div className={openedTask ? 'grid items-start gap-4 lg:grid-cols-2' : ''}>
                {/* Small screens show the details as a page of their own. */}
                <section aria-label={t('nav.tasks')} className={`min-w-0 overflow-hidden rounded-xl border bg-card ${openedTask ? 'max-lg:hidden' : ''}`}>
                    {downloads.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2.5 border-b px-3.5 py-3">
                            <SegmentedControl<StatusFilter> label={t('downloads.filter')} value={filter} onChange={setFilter} className="max-sm:w-full"
                                options={FILTERS.map(({value, label, matches}) => ({value, label: `${t(label)} ${downloads.filter(matches).length}`}))} />
                            <InputGroup className="w-auto flex-[1_1_10rem]">
                                <Search aria-hidden="true" />
                                <InputGroupInput value={query} onChange={event => setQuery(event.target.value)}
                                    aria-label={t('downloads.search')} placeholder={t('downloads.search')} />
                                {query && (
                                    <InputGroupButton iconOnly onClick={() => setQuery('')} aria-label={t('action.clear')}><X aria-hidden="true" /></InputGroupButton>
                                )}
                            </InputGroup>
                        </div>
                    )}
                    {visible.length === 0 ? (
                        <div className="space-y-3 px-4 py-12 text-center text-sm text-muted-foreground">
                            <p>{t(downloads.length === 0 ? 'downloads.empty' : 'downloads.noMatches')}</p>
                            {downloads.length === 0 && <Button variant="outline" onClick={() => navigate('download')}>{t('tasks.goDownload')}</Button>}
                        </div>
                    ) : (
                        <ul className="divide-y">
                            {visible.map(task => <TaskRow key={task.id} task={task} bulk={bulk} checked={checked.has(task.id)}
                                current={task.id === openedTask?.id} onClick={() => bulk ? toggle(task.id) : openTask(task.id)} />)}
                        </ul>
                    )}
                </section>
                {openedTask && (
                    <TaskDetails key={openedTask.id} task={openedTask} logs={logs[openedTask.id] ?? []} busy={busy} hasFixedDir={hasFixedDir}
                        onEdit={() => setEditing(openedTask)} onAction={action => void run(action, [openedTask])} onClose={() => openTask(null)} />
                )}
            </div>
            {editing && settings && (
                <EditRetryDialog task={editing} settings={settings} plans={plans} hasFixedDir={hasFixedDir} onClose={() => setEditing(null)}
                    onQueued={id => {
                        setEditing(null)
                        openTask(id)
                    }} />
            )}
            <ConfirmDialog open={confirming !== null} onOpenChange={open => { if (!open) setConfirming(null) }}
                title={t(confirming === 'cancel' ? 'tasks.cancelConfirmTitle' : 'tasks.removeConfirmTitle', {count: pickedByAction[confirming ?? 'remove'].length})}
                description={t(confirming === 'cancel' ? 'tasks.cancelConfirmDescription' : 'tasks.removeConfirmDescription')}
                confirmLabel={t(confirming === 'cancel' ? 'tasks.cancel' : 'action.removeRecord')}
                onConfirm={() => { if (confirming) void run(confirming, pickedByAction[confirming]) }} />
        </PageLayout>
    )
}

interface RowProps {
    task: DownloadTask
    bulk: boolean
    checked: boolean
    current: boolean
    onClick: () => void
}

function TaskRow({task, bulk, checked, current, onClick}: RowProps) {
    const {t} = useI18n()
    const failed = task.status === 'error'
    const className = 'flex w-full cursor-pointer items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-[current=true]:bg-accent'
    const content = (
        <>
            <span className="relative flex aspect-video w-18 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted text-muted-foreground max-sm:w-14">
                <Play className="size-3.5" aria-hidden="true" />
                {task.thumbnail && (
                    <img src={task.thumbnail} alt="" className="absolute inset-0 size-full object-cover"
                        onError={event => { event.currentTarget.style.display = 'none' }} />
                )}
            </span>
            <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{task.title || task.url}</span>
                {task.status === 'downloading' && <Progress value={task.progress || 0} aria-label={t('downloads.progress')} className="my-1.5 h-1" />}
                <span className={`block truncate text-[13px] tabular-nums ${failed ? 'text-destructive' : 'text-muted-foreground'}`}
                    title={failed ? splitErrorMessage(getTaskError(task, t)).summary : undefined}>{describeTask(task, t)}</span>
            </span>
            <Badge variant={STATUS_VARIANT[task.status] ?? 'outline'} className="shrink-0 max-sm:hidden">{t(`status.${task.status}`)}</Badge>
        </>
    )
    return (
        <li>
            {bulk
                ? <label className={className}><Checkbox checked={checked} onCheckedChange={onClick} />{content}</label>
                : <button type="button" className={className} aria-current={current || undefined} onClick={onClick}>{content}</button>}
        </li>
    )
}
