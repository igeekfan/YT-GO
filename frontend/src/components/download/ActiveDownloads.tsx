import {useI18n} from '../../i18n/context'
import {isActiveTask} from '../../lib/tasks'
import {useAppShell} from '../../lib/view'
import type {DownloadTask} from '../../types'
import {describeTask} from '../tasks/taskText'
import {Button} from '@/components/ui/button'
import {Progress} from '@/components/ui/progress'

const MAX_TASKS = 5

export default function ActiveDownloads({downloads}: {downloads: DownloadTask[]}) {
    const {t} = useI18n()
    const {navigate, openTask} = useAppShell()
    // Running tasks come before the ones that wait.
    const active = downloads.filter(isActiveTask)
        .sort((a, b) => Number(b.status === 'downloading') - Number(a.status === 'downloading') || a.createdAt.localeCompare(b.createdAt))

    return (
        <aside aria-labelledby="active-downloads-title" className="overflow-hidden rounded-xl border bg-card">
            <div className="flex items-center border-b py-2 pl-3.5 pr-2">
                <h2 id="active-downloads-title" className="flex-1 text-sm font-semibold">{t('downloads.active')}</h2>
                <Button variant="ghost" size="sm" onClick={() => navigate('tasks')}>{t('downloads.showAll')}</Button>
            </div>
            {active.length === 0 ? (
                <p className="px-3.5 py-6 text-center text-[13px] text-muted-foreground">{t('downloads.noActive')}</p>
            ) : (
                <ul className="divide-y">
                    {active.slice(0, MAX_TASKS).map(task => (
                        <li key={task.id}>
                            <button type="button" onClick={() => openTask(task.id)}
                                className="block w-full px-3.5 py-2.5 text-left hover:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                                <span className="block truncate text-sm font-medium">{task.title || task.url}</span>
                                <Progress value={task.progress || 0} aria-label={t('downloads.progress')} className="my-1.5 h-1" />
                                <span className="block truncate text-[13px] tabular-nums text-muted-foreground">{describeTask(task, t)}</span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </aside>
    )
}
