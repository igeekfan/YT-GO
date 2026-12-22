import {ListVideo} from 'lucide-react'
import type {MediaDownloadController} from '../../hooks/useMediaDownload'
import {useI18n} from '../../i18n/context'
import {formatDuration} from '../../lib/formatUtils'
import {Button} from '@/components/ui/button'

export default function MediaSummary({media}: {media: MediaDownloadController}) {
    const {t} = useI18n()
    const {videoInfo} = media
    if (!videoInfo) return null

    return (
        <div className="flex gap-4 px-4.5 py-4">
            {videoInfo.thumbnail && (
                <img src={videoInfo.thumbnail} alt="" className="aspect-video w-28 shrink-0 self-start rounded-lg bg-muted object-cover sm:w-44"
                    onError={event => { event.currentTarget.style.display = 'none' }} />
            )}
            <div className="min-w-0 flex-1">
                <h2 className="line-clamp-3 break-words text-base font-semibold leading-snug">{videoInfo.title}</h2>
                <p className="mt-1 break-words text-[13px] text-muted-foreground">
                    {[videoInfo.uploader, videoInfo.duration > 0 && formatDuration(videoInfo.duration), videoInfo.platform].filter(Boolean).join(' · ')}
                </p>
                {media.hasPlaylistToOpen && (
                    <Button variant="outline" size="sm" className="mt-2.5 max-sm:h-10" disabled={media.isGettingInfo || media.isStarting}
                        onClick={() => void media.openPlaylist()}>
                        <ListVideo className="size-4" aria-hidden="true" />{t('collection.openPlaylist')}
                    </Button>
                )}
            </div>
        </div>
    )
}
