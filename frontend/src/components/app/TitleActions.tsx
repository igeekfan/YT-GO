import {CircleArrowUp, Moon, RefreshCw, Sun} from 'lucide-react'
import type {AppUpdate} from '../../hooks/useAppUpdate'
import type {Theme} from '../../hooks/useSettingsController'
import {useI18n} from '../../i18n/context'
import {Button} from '@/components/ui/button'
import {cn} from '@/lib/utils'

interface Props {
    appUpdate: AppUpdate
    theme: Theme
    onToggleTheme: () => void
}

/** Always at the top right, also in narrow windows. */
export default function TitleActions({appUpdate, theme, onToggleTheme}: Props) {
    const {t} = useI18n()
    const {info, checking} = appUpdate
    const checkLabel = t(checking ? 'settings.appUpdateChecking' : 'settings.appUpdateCheck')
    const themeLabel = t(theme === 'dark' ? 'app.theme.useLight' : 'app.theme.useDark')
    const ThemeIcon = theme === 'dark' ? Sun : Moon

    return (
        <>
            {info?.hasUpdate ? <UpdateButton appUpdate={appUpdate} version={info.latestVersion} /> : (
                <Button variant="ghost" size="icon" className="shrink-0 text-muted-foreground" title={checkLabel} aria-label={checkLabel} aria-busy={checking}
                    onClick={() => void appUpdate.checkNow()}>
                    <RefreshCw className={cn('size-4', checking && 'animate-spin')} aria-hidden="true" />
                </Button>
            )}
            <Button variant="ghost" size="icon" className="shrink-0 text-muted-foreground" title={themeLabel} aria-label={themeLabel} onClick={onToggleTheme}>
                <ThemeIcon className="size-4" aria-hidden="true" />
            </Button>
        </>
    )
}

function UpdateButton({appUpdate, version}: {appUpdate: AppUpdate; version: string}) {
    const {t} = useI18n()
    const name = t('nav.update', {version})
    const progress = appUpdate.downloading ? `${appUpdate.percent}%` : ''

    return (
        <Button variant="outline" size="sm" title={name} aria-label={[name, progress].filter(Boolean).join(' ')} onClick={() => appUpdate.openUpdate()}
            className="h-7 shrink-0 rounded-full border-success/30 bg-success/10 px-2.5 text-success hover:bg-success/20 hover:text-success">
            <CircleArrowUp className={cn('size-4', progress && 'max-sidebar:hidden')} aria-hidden="true" />
            {progress ? <span className="tabular-nums">{progress}</span> : <span className="max-sidebar:hidden">{t('dep.update')}</span>}
        </Button>
    )
}
