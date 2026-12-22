import {isFolderDenied, splitErrorMessage} from '../../lib/errorMessage'
import {DOWNLOAD_QUALITIES} from '../../lib/downloadProfiles'
import type {DownloadTask} from '../../types'
import type {BadgeProps} from '@/components/ui/badge'

type Translate = (key: string, params?: Record<string, string | number>) => string

export function describeQuality(quality: string, t: Translate): string {
    if (quality === 'audio' || quality.startsWith('fa:')) return t('format.mode.audioOnly')
    return DOWNLOAD_QUALITIES.some(preset => preset === quality) ? t(`quality.${quality}`) : t('quality.custom')
}

/** Why a task failed. A refused folder gets a plain reason above the raw text. */
export function getTaskError(task: DownloadTask, t: Translate): string {
    return isFolderDenied(task.error) ? `${t('error.folderDenied')}\n${task.error}` : task.error
}

/** One line on what a task is doing or how it ended. */
export function describeTask(task: DownloadTask, t: Translate): string {
    switch (task.status) {
        case 'downloading':
            return [`${(task.progress || 0).toFixed(1)}%`, task.speed, task.eta && t('downloads.eta', {time: task.eta})].filter(Boolean).join(' · ')
        case 'pending':
            return t('downloads.waiting')
        case 'error':
            return splitErrorMessage(getTaskError(task, t)).summary || t('status.error')
        default:
            return [describeQuality(task.quality, t), task.size].filter(Boolean).join(' · ')
    }
}

export const STATUS_VARIANT: Record<string, BadgeProps['variant']> = {
    pending: 'outline', downloading: 'secondary', completed: 'success', error: 'destructive', cancelled: 'outline',
}
