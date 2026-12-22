import {lazy, Suspense} from 'react'
import {ChevronDown, Download, RefreshCw} from 'lucide-react'
import type {MediaDownloadController} from '../../hooks/useMediaDownload'
import type {SettingsController} from '../../hooks/useSettingsController'
import {useI18n} from '../../i18n/context'
import {backendMode, getWebConfig} from '../../lib/backend'
import {useAppShell} from '../../lib/view'
import type {DownloadTask} from '../../types'
import PageLayout from '../app/PageLayout'
import ActiveDownloads from './ActiveDownloads'
import LinkInput from './LinkInput'
import {Button} from '@/components/ui/button'
import {Collapsible, CollapsibleContent, CollapsibleTrigger} from '@/components/ui/collapsible'

const MediaItemList = lazy(() => import('./MediaItemList'))
const MediaSummary = lazy(() => import('./MediaSummary'))
const QualityPicker = lazy(() => import('./QualityPicker'))
const DownloadOptionsPanel = lazy(() => import('./DownloadOptionsPanel'))

const STEPS = ['link', 'quality', 'start'] as const

interface Props {
    ytdlpMissing: boolean
    settings: SettingsController
    media: MediaDownloadController
    downloads: DownloadTask[]
}

function GettingStarted() {
    const {t} = useI18n()
    const {openGuide} = useAppShell()
    return (
        <section aria-labelledby="getting-started-title" className="rounded-xl border bg-card px-5.5 py-5">
            <h2 id="getting-started-title" className="text-[15px] font-semibold">{t('start.title')}</h2>
            <ol className="mt-3 list-decimal space-y-2.5 pl-5 text-sm">
                {STEPS.map(step => (
                    <li key={step}>
                        <span className="font-medium">{t(`start.${step}`)}</span>
                        <span className="block text-[13px] text-muted-foreground">{t(`start.${step}Hint`)}</span>
                    </li>
                ))}
            </ol>
            <Button variant="outline" size="sm" className="mt-4 max-sm:h-10" onClick={openGuide}>{t('guide.open')}</Button>
        </section>
    )
}

export default function DownloadPage({ytdlpMissing, settings, media, downloads}: Props) {
    const {t} = useI18n()
    const {openSettings} = useAppShell()
    const {isList, pickedItems, isStarting, hasDirectory, outputDir} = media
    const hasFixedDir = getWebConfig()?.hasFixedDir ?? false
    const hasResult = !!media.videoInfo || isList

    const summary = [
        !isList && media.customFormatLabel
            || (media.task.quality ? t(media.task.quality === 'audio' ? 'format.mode.audioOnly' : `quality.${media.task.quality}`) : t('batch.mixed')),
        outputDir ? t('download.savingTo', {path: outputDir}) : media.hasMixedPlans && t('outputDir.mixed'),
    ].filter(Boolean).join(' · ')

    return (
        <PageLayout title={t('nav.download')} className="max-w-[1096px]">
            <div className="grid items-start gap-3.5 lg:grid-cols-[minmax(0,1fr)_280px] lg:gap-5">
                <div className="flex min-w-0 flex-col gap-3.5">
                    {ytdlpMissing && (
                        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-warning/10 px-4 py-2.5 text-sm text-warning">
                            {t('ytdlp.notFound')}
                            <Button variant="outline" size="sm" className="text-foreground" onClick={() => openSettings('deps')}>{t('web.openSettings')}</Button>
                        </div>
                    )}
                    <LinkInput media={media} />
                    {settings.currentSettings && !hasDirectory && (
                        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-warning/10 px-4 py-2.5 text-sm text-warning">
                            {t(backendMode === 'web' ? 'web.noDirHint' : 'download.noDir')}
                            <Button variant="outline" size="sm" className="text-foreground" onClick={() => openSettings('download')}>{t('web.openSettings')}</Button>
                        </div>
                    )}
                    {!media.url.trim() && <GettingStarted />}
                    {hasResult && (
                        <section aria-label={t('download.taskOptions')} className="rounded-xl border bg-card">
                            <Suspense fallback={null}>
                                {isList ? <MediaItemList media={media} /> : (
                                    <>
                                        <MediaSummary media={media} />
                                        <div className="border-t px-4.5 pt-3.5"><QualityPicker media={media} /></div>
                                    </>
                                )}
                            </Suspense>
                            <Collapsible defaultOpen={!hasDirectory} className={isList ? 'border-t' : ''}>
                                <CollapsibleTrigger asChild>
                                    <Button variant="ghost" className="group mx-1.5 my-2">
                                        {t('download.moreOptions')}
                                        <ChevronDown aria-hidden="true" className="size-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
                                    </Button>
                                </CollapsibleTrigger>
                                <CollapsibleContent>
                                    <Suspense fallback={null}>
                                        <DownloadOptionsPanel media={media} hasFixedDir={hasFixedDir} savingPlan={settings.savingDownloadProfiles} />
                                    </Suspense>
                                </CollapsibleContent>
                            </Collapsible>
                            {/* Stays in view while the options above scroll. */}
                            <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 rounded-b-xl border-t bg-card px-4.5 py-3.5">
                                <span className="min-w-0 flex-[1_1_12rem] truncate text-[13px] text-muted-foreground" title={summary}>{summary}</span>
                                <Button variant="brand" size="lg" className="max-sm:flex-1" onClick={() => void media.download()}
                                    disabled={isStarting || !hasDirectory || settings.savingDownloadProfiles || (isList && pickedItems.length === 0)}>
                                    {isStarting
                                        ? <RefreshCw className="size-4 animate-spin" aria-hidden="true" />
                                        : <Download className="size-4" aria-hidden="true" />}
                                    {isStarting ? t('download.starting') : isList ? t('collection.download', {count: pickedItems.length}) : t('download.start')}
                                </Button>
                            </div>
                        </section>
                    )}
                </div>
                <ActiveDownloads downloads={downloads} />
            </div>
        </PageLayout>
    )
}
