import {ExternalLink} from 'lucide-react'
import type {AppUpdate} from '../../hooks/useAppUpdate'
import {useI18n} from '../../i18n/context'
import {compareVersions, parseReleaseNotes} from '../../lib/releaseNotes'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {ConfirmDialog} from '@/components/ui/confirm-dialog'
import {Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Progress} from '@/components/ui/progress'

const megabytes = (bytes: number) => (bytes / 1024 / 1024).toFixed(1)

/** Shows what a new version brings, what the last update brought, or the whole changelog. */
export default function UpdateDialog({appUpdate}: {appUpdate: AppUpdate}) {
    const {t} = useI18n()
    const {info, dialog, updated, downloading, installing, activeDownloads} = appUpdate
    // The changelog also works before the first check for updates.
    const range = dialog === 'updated' && updated ? {from: updated.previousVersion, to: updated.version}
        : dialog === 'update' && info ? {from: info.currentVersion, to: info.latestVersion}
            : null
    const title = dialog === 'updated' && updated ? t('settings.appUpdateSucceeded', {version: updated.version})
        : dialog === 'update' && info ? t('settings.appUpdateAvailable', {version: info.latestVersion})
            : t('settings.appUpdateHistory')

    return (
        <>
            <Dialog open={dialog !== null} onOpenChange={open => { if (!open) appUpdate.closeDialog() }}>
                <DialogContent className="sm:max-w-[600px]" aria-describedby={range?.from ? undefined : ''}>
                    <DialogHeader>
                        <DialogTitle>{title}</DialogTitle>
                        {range?.from && <DialogDescription className="tabular-nums">v{range.from} → v{range.to}</DialogDescription>}
                    </DialogHeader>
                    <DialogBody tabIndex={0} className="min-h-40 focus-visible:outline-hidden">
                        <ReleaseList appUpdate={appUpdate} range={range} />
                    </DialogBody>
                    {dialog === 'update' && info?.hasUpdate && <UpdateFooter appUpdate={appUpdate} />}
                </DialogContent>
            </Dialog>
            {/* Closing the app stops these downloads. */}
            <ConfirmDialog open={appUpdate.confirming && !downloading && !installing} onOpenChange={open => { if (!open) appUpdate.cancelConfirm() }}
                onConfirm={() => void appUpdate.install()} title={t('settings.appUpdateInterruptTitle')}
                description={t('settings.appUpdateInterruptHint', {count: activeDownloads})} confirmLabel={t('settings.appUpdateRestart')} />
        </>
    )
}

function ReleaseList({appUpdate, range}: {appUpdate: AppUpdate; range: {from: string; to: string} | null}) {
    const {t, lang} = useI18n()
    const {notes, notesLoading, notesError, currentVersion} = appUpdate
    const shown = notes.items.filter(({version}) => !range
        || (compareVersions(version, range.to) <= 0 && (range.from ? compareVersions(version, range.from) > 0 : version === range.to)))

    return (
        <>
            {shown.length > 0 && <ol className="divide-y">
                {shown.map(({version, publishedAt, notes: markdown}) => {
                    const lines = parseReleaseNotes(markdown, lang)
                    return (
                        <li key={version} className="space-y-1.5 py-4 first:pt-0 last:pb-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-[15px] font-semibold tabular-nums">v{version}</h3>
                                {!range && version === currentVersion && <Badge variant="secondary">{t('settings.appUpdateCurrent')}</Badge>}
                                {publishedAt && <time dateTime={publishedAt} className="text-[13px] text-muted-foreground">{new Date(publishedAt).toLocaleDateString(lang)}</time>}
                            </div>
                            {lines.length === 0 && <p className="text-sm text-muted-foreground">{t('settings.appUpdateNotesEmpty')}</p>}
                            {lines.map((line, index) => line.kind === 'heading' ? (
                                <h4 key={index} className="pt-1.5 text-sm font-medium">{line.text}</h4>
                            ) : line.kind === 'item' ? (
                                <p key={index} style={{marginLeft: `${line.depth}rem`}}
                                    className="relative pl-3.5 text-sm leading-relaxed [overflow-wrap:anywhere] before:absolute before:left-0.5 before:top-[0.65em] before:size-1 before:rounded-full before:bg-muted-foreground">
                                    {line.text}
                                </p>
                            ) : (
                                <p key={index} className="text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">{line.text}</p>
                            ))}
                        </li>
                    )
                })}
            </ol>}
            <div className="pt-4 first:pt-0 empty:hidden">
                {notesLoading ? <p role="status" className="text-sm text-muted-foreground">{t('dirBrowser.loading')}</p>
                    : notesError ? (
                        <div role="alert" className="flex flex-col items-start gap-3 text-sm">
                            <p className="text-destructive [overflow-wrap:anywhere]">{t('settings.appUpdateNotesError')}: {notesError}</p>
                            <Button variant="outline" size="sm" onClick={() => void appUpdate.loadNotes()}>{t('action.retry')}</Button>
                        </div>
                    ) : !range && notes.hasMore ? (
                        <Button variant="outline" size="sm" onClick={() => void appUpdate.loadNotes()}>{t('settings.appUpdateOlder')}</Button>
                    ) : shown.length === 0 && <p className="text-sm text-muted-foreground">{t('settings.appUpdateNotesEmpty')}</p>}
            </div>
        </>
    )
}

function UpdateFooter({appUpdate}: {appUpdate: AppUpdate}) {
    const {t} = useI18n()
    const {info, download, downloading, ready, percent, installing, canInstall, error} = appUpdate
    const restarts = info?.restartsApp === true
    const hint = installing && restarts ? t('settings.appUpdateInstalling')
        : ready && download ? t(restarts ? 'settings.appUpdateReady' : 'settings.appUpdateDownloaded', {version: download.version})
            : canInstall ? t(restarts ? 'settings.appUpdateHint' : 'settings.appUpdatePackageHint') : ''

    return (
        <DialogFooter className="flex-wrap gap-x-4">
            <div className="min-w-0 flex-[1_1_14rem] space-y-1.5 text-[13px] text-muted-foreground">
                {downloading && download ? (
                    <>
                        <div className="flex flex-wrap justify-between gap-x-4 tabular-nums">
                            <span>{t('settings.appUpdateDownloading', {percent})}</span>
                            {download.total > 0 && (
                                <span>{megabytes(download.downloaded)} / {megabytes(download.total)} MB · {megabytes(download.bytesPerSecond)} MB/s</span>
                            )}
                        </div>
                        <Progress value={percent} aria-label={t('settings.appUpdateDownloading', {percent})} className="h-1.5" />
                    </>
                ) : error ? <p role="alert" className="text-destructive [overflow-wrap:anywhere]">{error}</p>
                    : <p role="status">{hint}</p>}
            </div>
            {downloading ? <Button variant="outline" onClick={appUpdate.cancelDownload}>{t('action.cancel')}</Button>
                : !canInstall ? (
                    <Button onClick={appUpdate.openReleasePage}>{t('settings.appUpdateOpenRelease')} <ExternalLink aria-hidden="true" className="size-4" /></Button>
                ) : (
                    <Button onClick={() => void appUpdate.update()} disabled={installing}>
                        {t(!ready ? 'dep.update' : restarts ? 'settings.appUpdateRestart' : 'settings.appUpdateOpenPackage')}
                    </Button>
                )}
        </DialogFooter>
    )
}
