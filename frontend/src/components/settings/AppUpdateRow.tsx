import {RefreshCw} from 'lucide-react'
import {useI18n} from '../../i18n/context'
import type {AppUpdate} from '../../hooks/useAppUpdate'
import {Button} from '@/components/ui/button'

export default function AppUpdateRow({appUpdate}: {appUpdate: AppUpdate}) {
    const {t} = useI18n()
    const {info, checking, download, downloading, ready, percent, error, currentVersion} = appUpdate
    const status = downloading ? t('settings.appUpdateDownloading', {percent})
        : ready && download ? t('settings.appUpdateDownloaded', {version: download.version})
            : info?.hasUpdate ? t('settings.appUpdateAvailable', {version: info.latestVersion})
                : info && t('settings.appUpdateUpToDate')
    const version = currentVersion && t('settings.currentVersion', {version: currentVersion})

    return (
        <div className="space-y-3 px-4.5 py-3.5">
            <div className="flex min-h-9 flex-wrap items-center justify-between gap-x-6 gap-y-2.5">
                <div className="min-w-0 flex-[1_1_14rem]">
                    <div className="text-sm font-medium">{t('settings.appUpdate')}</div>
                    <div role="status" className="text-[13px] text-muted-foreground">{[version, status].filter(Boolean).join(' · ')}</div>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button variant="outline" onClick={appUpdate.openHistory}>{t('settings.appUpdateHistory')}</Button>
                    {info?.hasUpdate ? <Button onClick={() => appUpdate.openUpdate()}>{t('dep.update')}</Button> : (
                        <Button variant="outline" onClick={() => void appUpdate.check()} disabled={checking}>
                            <RefreshCw aria-hidden="true" className={`size-4 ${checking ? 'animate-spin' : ''}`} />
                            {t(checking ? 'settings.appUpdateChecking' : 'settings.appUpdateCheck')}
                        </Button>
                    )}
                </div>
            </div>
            {error && <p role="alert" className="text-[13px] text-destructive [overflow-wrap:anywhere]">{error}</p>}
        </div>
    )
}
