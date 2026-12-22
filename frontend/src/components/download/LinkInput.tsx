import {useRef, useState, type ChangeEvent} from 'react'
import {CircleAlert, RefreshCw, X} from 'lucide-react'
import type {MediaDownloadController} from '../../hooks/useMediaDownload'
import {useStoredHeight} from '../../hooks/useStoredHeight'
import {useI18n} from '../../i18n/context'
import {getWebConfig} from '../../lib/backend'
import {isFolderDenied} from '../../lib/errorMessage'
import {useAppShell} from '../../lib/view'
import ErrorDetails from '../ErrorDetails'
import ResizeHandle from '../ResizeHandle'
import {Button} from '@/components/ui/button'

const MAX_LINK_FILE_KIB = 128
const MIN_VISIBLE_LINES = 5
const MAX_VISIBLE_LINES = 10

export default function LinkInput({media}: {media: MediaDownloadController}) {
    const {t} = useI18n()
    const {navigate, openSettings} = useAppShell()
    const input = useRef<HTMLTextAreaElement>(null)
    const [height, setHeight] = useStoredHeight('YT-GO-link-height')
    const fileInput = useRef<HTMLInputElement>(null)
    const [importError, setImportError] = useState('')
    const {url, linkKind, failure, isGettingInfo, isStarting} = media
    const hasResult = !!media.videoInfo || media.isList
    const busy = isGettingInfo || isStarting
    const lineCount = url.split('\n').length

    const importLinks = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if (!file) return
        setImportError('')
        if (!file.name.toLowerCase().endsWith('.txt')) {
            setImportError('batch.importType')
            return
        }
        if (file.size > MAX_LINK_FILE_KIB * 1024) {
            setImportError('batch.importSize')
            return
        }
        try {
            const text = new TextDecoder('utf-8', {fatal: true}).decode(await file.arrayBuffer()).replace(/\r\n?/g, '\n')
            if (!text.trim()) setImportError('batch.importEmpty')
            else if (text.includes('\0')) setImportError('batch.importReadFailed')
            else media.handleURLChange(url && !url.endsWith('\n') ? `${url}\n${text}` : url + text)
        } catch {
            setImportError('batch.importReadFailed')
        }
    }

    const describeInput = () => {
        if (!linkKind) return ''
        if (linkKind === 'batch') return t('link.batch', {count: url.split('\n').filter(line => line.trim()).length})
        // Until the options are visible, say what a direct download would use.
        const quality = media.task.quality === 'audio' ? t('format.mode.audioOnly') : t(`quality.${media.task.quality}`)
        return [t(`link.${linkKind}`), !hasResult && (media.activePlan?.name ?? quality)].filter(Boolean).join(' · ')
    }

    return (
        <section className="rounded-xl border bg-card p-3.5">
            <textarea
                ref={input}
                style={{height: height ?? undefined}}
                value={url}
                rows={Math.min(MAX_VISIBLE_LINES, Math.max(MIN_VISIBLE_LINES, lineCount))}
                spellCheck={false}
                autoCapitalize="none"
                aria-label={t('download.link')}
                placeholder={t('link.placeholder')}
                disabled={busy}
                onChange={event => {
                    setImportError('')
                    media.handleURLChange(event.target.value)
                }}
                onKeyDown={event => {
                    // Enter adds a line, so the shortcut needs a modifier once there is something to look up.
                    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) {
                        event.preventDefault()
                        void media.getInfo()
                    }
                }}
                className="block w-full resize-none rounded-lg border border-input bg-card px-3 py-2.5 text-base leading-relaxed transition-[border-color,box-shadow] duration-150 placeholder:text-muted-foreground hover:border-muted-foreground focus-visible:border-ring focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-ring/15 disabled:opacity-60 md:text-[15px]"
            />
            <ResizeHandle label={t('link.resize')} target={input} edge="bottom" min={72}
                getMax={() => window.innerHeight * 0.6} onResize={setHeight} />
            <input ref={fileInput} type="file" accept=".txt" hidden onChange={event => void importLinks(event)} />
            <div className="mt-1 flex flex-wrap items-center gap-2">
                <span role="status" className="min-w-0 flex-[1_1_9rem] break-words empty:max-sm:hidden max-sm:basis-full text-[13px] text-muted-foreground">{describeInput()}</span>
                <Button variant="ghost" disabled={busy} onClick={() => fileInput.current?.click()}>{t('batch.import')}</Button>
                {url && <Button variant="ghost" disabled={isStarting} onClick={media.clearInput}>{t('action.clear')}</Button>}
                {media.canQuickDownload && !hasResult && (
                    <Button variant="outline" disabled={busy || !media.hasDirectory} onClick={() => void media.quickDownload()}>{t('download.quick')}</Button>
                )}
                <Button variant={hasResult ? 'outline' : 'default'} className="max-sm:flex-1" disabled={busy || !linkKind} onClick={() => void media.getInfo()}>
                    {isGettingInfo && <RefreshCw className="size-4 animate-spin" aria-hidden="true" />}
                    {t(isGettingInfo ? 'url.gettingInfo' : 'url.getInfo')}
                </Button>
            </div>
            {importError && <p role="alert" className="mt-2 text-sm text-destructive">{t(importError, {limit: MAX_LINK_FILE_KIB})}</p>}
            {failure && (
                <div role="alert" className="mt-3 flex items-start gap-2.5 rounded-lg bg-destructive/8 py-2 pl-3 pr-2 text-destructive">
                    <CircleAlert className="mt-2 size-4 shrink-0" aria-hidden="true" />
                    <div className="min-w-0 flex-1 pb-1 pt-1.5">
                        <p className="text-sm font-medium">{t(failure.titleKey)}</p>
                        <ErrorDetails key={failure.id} message={failure.message}
                            actions={/cookie/i.test(failure.message) ? (
                                <Button variant="outline" size="sm" className="text-foreground max-sm:h-10" onClick={() => navigate('network')}>
                                    {t('error.cookieSettings')}
                                </Button>
                            ) : isFolderDenied(failure.message) && !getWebConfig()?.hasFixedDir && (
                                <Button variant="outline" size="sm" className="text-foreground max-sm:h-10" onClick={() => openSettings('download')}>
                                    {t('error.changeFolder')}
                                </Button>
                            )} />
                    </div>
                    <Button variant="ghost" size="icon" onClick={media.dismissFailure} aria-label={t('action.close')}>
                        <X className="size-4" aria-hidden="true" />
                    </Button>
                </div>
            )}
        </section>
    )
}
