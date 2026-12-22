import {CancelDownload, RemoveDownload, RetryDownload} from './backend'
import type {DownloadTask} from '../types'

export function isActiveTask(task: DownloadTask) {
    return task.status === 'pending' || task.status === 'downloading'
}

export function isRetryableTask(task: DownloadTask) {
    return task.status === 'error' || task.status === 'cancelled'
}

export type TaskAction = 'retry' | 'cancel' | 'remove'

const RUN: Record<TaskAction, (id: string) => Promise<unknown>> = {
    retry: RetryDownload, cancel: CancelDownload, remove: RemoveDownload,
}

/** Applies an action to each task in turn, and keeps going when one of them fails. */
export async function runTaskAction(action: TaskAction, tasks: DownloadTask[]) {
    const done = new Set<string>()
    const failures: unknown[] = []
    for (const {id} of tasks) {
        try {
            await RUN[action](id)
            done.add(id)
        } catch (error) {
            failures.push(error)
        }
    }
    return {done, failures}
}
