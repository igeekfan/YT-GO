import type {MediaDownloadController, MediaItem} from '../../hooks/useMediaDownload'
import {useI18n} from '../../i18n/context'
import {formatDuration} from '../../lib/formatUtils'
import QualityPicker from './QualityPicker'
import {Badge, type BadgeProps} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Checkbox} from '@/components/ui/checkbox'

const STATUS_VARIANT: Record<MediaItem['status'], BadgeProps['variant']> = {
    ready: 'success', downloaded: 'success', queued: 'secondary', duplicate: 'warning', invalid: 'destructive', error: 'destructive',
}

/** Videos of a playlist, or the pasted links, with their own plan and quality. */
export default function MediaItemList({media}: {media: MediaDownloadController}) {
    const {t} = useI18n()
    const {playlistInfo, items, pickedItems, setSelectedItems, isStarting} = media
    const selectable = items.filter(item => item.selectable)
    const allSelected = selectable.length > 0 && pickedItems.length === selectable.length
    const hasDownloaded = items.some(item => item.status === 'downloaded')

    const pick = (picked: MediaItem[]) => setSelectedItems(new Set(picked.map(item => item.index)))
    const toggle = (index: number) => setSelectedItems(current => {
        const next = new Set(current)
        if (!next.delete(index)) next.add(index)
        return next
    })

    const title = playlistInfo
        ? playlistInfo.title || t(`collection.${playlistInfo.kind === 'channel' ? 'channel' : 'playlist'}.detected`)
        : t('batch.title')
    const summary = [
        playlistInfo?.uploader,
        t(playlistInfo ? 'collection.count' : 'batch.readyCount', {count: playlistInfo ? items.length : selectable.length}),
        t('collection.selected', {count: pickedItems.length}),
    ].filter(Boolean).join(' · ')

    return (
        <>
            <div className="flex flex-wrap items-center gap-2 px-4.5 py-3.5">
                <div className="min-w-0 flex-[1_1_12.5rem]">
                    <h2 className="line-clamp-2 break-words text-base font-semibold leading-snug">{title}</h2>
                    <p role="status" className="text-[13px] text-muted-foreground">{summary}</p>
                </div>
                {hasDownloaded && (
                    <Button variant="outline" size="sm" className="max-sm:h-10" disabled={isStarting}
                        onClick={() => pick(selectable.filter(item => item.status !== 'downloaded'))}>{t('collection.selectNew')}</Button>
                )}
                {selectable.length > 0 && (
                    <Button variant="ghost" size="sm" className="max-sm:h-10" disabled={isStarting} onClick={() => pick(allSelected ? [] : selectable)}>
                        {t(allSelected ? 'collection.selectNone' : 'collection.selectAll')}
                    </Button>
                )}
            </div>
            <div className="border-t px-4.5 py-3.5"><QualityPicker media={media} /></div>
            <ul className="max-h-75 divide-y overflow-y-auto border-t">
                {items.map(item => {
                    const quality = t(item.quality === 'audio' ? 'format.mode.audioOnly' : `quality.${item.quality}`)
                    // The quality is worth naming only when it is not the one from the plan.
                    const setting = !item.plan ? quality : item.plan.quality === item.quality ? item.plan.name : `${item.plan.name} · ${quality}`
                    return (
                        <li key={item.index}>
                            <label className={`flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 px-4.5 py-2 text-sm ${item.selectable ? 'cursor-pointer hover:bg-accent' : 'text-muted-foreground'}`}>
                                <Checkbox checked={item.selectable && item.selected} disabled={!item.selectable || isStarting} onCheckedChange={() => toggle(item.index)} />
                                <span className="min-w-0 flex-1 truncate" title={item.title}>{item.title}</span>
                                {item.selectable && <Badge variant="secondary" className="max-w-40 max-sm:max-w-28"><span className="truncate">{setting}</span></Badge>}
                                {item.status === 'ready' && item.video
                                    ? item.duration > 0 && <span className="shrink-0 text-[13px] tabular-nums text-muted-foreground">{formatDuration(item.duration)}</span>
                                    : <Badge variant={STATUS_VARIANT[item.status]}>{t(`batch.status.${item.status}`)}</Badge>}
                                {item.error && <span className="line-clamp-2 basis-full pl-7 text-xs text-destructive [overflow-wrap:anywhere]">{item.error}</span>}
                            </label>
                        </li>
                    )
                })}
            </ul>
        </>
    )
}
