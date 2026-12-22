import {useCallback, useEffect, useRef, useState, type ReactNode} from 'react'
import {RefreshCw} from 'lucide-react'
import {
    CheckFFmpegVersion, CheckYtDlpVersion, GetDepStatus, GetFFmpegInstallState, InstallFFmpeg, InstallYtDlp, UpdateDeno, UpdateYtDlp,
    backendMode,
} from '../../lib/backend'
import {useI18n} from '../../i18n/context'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Progress} from '@/components/ui/progress'
import {SettingsCard} from './SettingsLayout'

type DependencyStatus = Awaited<ReturnType<typeof GetDepStatus>>
type VersionCheck = Awaited<ReturnType<typeof CheckYtDlpVersion>>
type FFmpegVersionCheck = Awaited<ReturnType<typeof CheckFFmpegVersion>>
type FFmpegInstallState = Awaited<ReturnType<typeof GetFFmpegInstallState>>

const FFMPEG_POLL_INTERVAL = 500
const YTDLP_COMMANDS = [
    ['install.windowsWinget', 'winget install yt-dlp'],
    ['install.windowsScoop', 'scoop install yt-dlp'],
    ['install.macHomebrew', 'brew install yt-dlp'],
    ['install.linuxPip', 'pip install yt-dlp'],
] as const

function errorDetail(error: unknown): string {
    const message = error instanceof Error ? error.message : String(error)
    return message ? `: ${message}` : ''
}

interface RowProps {
    name: string
    status?: {found: boolean; version: string; path: string}
    badge?: ReactNode
    actions?: ReactNode
    progress?: {label: string; percent: number}
    result?: string
    install?: {title: string; commands: string[]; note?: string}
}

function DependencyRow({name, status, badge, actions, progress, result, install}: RowProps) {
    const {t} = useI18n()
    return (
        <div className="space-y-2.5 px-4.5 py-3.5">
            <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-[1_1_14rem]">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium">{name}</span>
                        <Badge variant={!status ? 'outline' : status.found ? 'success' : 'destructive'}>
                            {t(!status ? 'dep.checking' : status.found ? 'dep.found' : 'dep.notFound')}
                        </Badge>
                        {badge}
                    </div>
                    {status?.found && (
                        <div className="break-words text-[13px] text-muted-foreground">{[status.version, status.path].filter(Boolean).join(' · ')}</div>
                    )}
                </div>
                {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
            </div>
            {progress && (
                <div className="space-y-1.5">
                    <p className="text-[13px] text-muted-foreground">{progress.label}</p>
                    <Progress value={progress.percent} aria-label={progress.label} className="h-1.5" />
                </div>
            )}
            {result && <p role="status" className="whitespace-pre-wrap break-words rounded-lg bg-muted px-3 py-2.5 text-[13px]">{result}</p>}
            {install && status && !status.found && (
                <div className="space-y-1.5 rounded-lg bg-muted px-3 py-2.5">
                    <div className="text-[13px] font-medium">{install.title}</div>
                    {install.commands.map(command => <code key={command} className="block break-words text-xs">{command}</code>)}
                    {install.note && <p className="text-[13px] text-muted-foreground">{install.note}</p>}
                </div>
            )}
        </div>
    )
}

export default function DependenciesSection({onYtDlpUpdated}: {onYtDlpUpdated: () => void}) {
    const {t} = useI18n()
    const [status, setStatus] = useState<DependencyStatus | null>(null)
    const [activity, setActivity] = useState<'refresh' | 'check' | 'ytdlp' | 'deno' | 'ffmpegCheck' | null>('refresh')
    const [versionCheck, setVersionCheck] = useState<VersionCheck | null>(null)
    const [ytdlpResult, setYtdlpResult] = useState('')
    const [denoResult, setDenoResult] = useState('')
    const [ffmpegCheck, setFFmpegCheck] = useState<FFmpegVersionCheck | null>(null)
    const [ffmpegInstall, setFFmpegInstall] = useState<FFmpegInstallState | null>(null)
    const [ffmpegResult, setFFmpegResult] = useState('')
    const [ffmpegFailed, setFFmpegFailed] = useState(false)
    const ffmpegPoll = useRef<number | undefined>(undefined)
    const mounted = useRef(true)
    const [refreshError, setRefreshError] = useState('')

    const refresh = useCallback(async () => {
        setActivity('refresh')
        setRefreshError('')
        try {
            const next = await GetDepStatus()
            setStatus(next)
            // Says by itself when yt-dlp is out of date. The button reports failures.
            if (next.ytdlp.found) CheckYtDlpVersion().then(setVersionCheck).catch(console.error)
        } catch (error) { setRefreshError(t('dep.refreshFailed') + errorDetail(error)) }
        finally { setActivity(null) }
    }, [t])

    // Detection starts external programs, so run it once per visit.
    useEffect(() => { void refresh() }, []) // eslint-disable-line react-hooks/exhaustive-deps

    // The installation runs in the backend, so it continues while this page is
    // closed. Pick it up again when the page opens.
    useEffect(() => {
        mounted.current = true
        GetFFmpegInstallState()
            .then(state => { if (mounted.current && state.status === 'running') followFFmpegInstall(state) })
            .catch(console.error)
        return () => {
            mounted.current = false
            window.clearTimeout(ffmpegPoll.current)
        }
    }, []) // eslint-disable-line react-hooks/exhaustive-deps

    const failFFmpegInstall = (error: unknown) => {
        setFFmpegInstall(null)
        setFFmpegFailed(true)
        setFFmpegResult(t('dep.ffmpegInstallFail') + errorDetail(error))
    }

    const followFFmpegInstall = (state: FFmpegInstallState) => {
        if (!mounted.current) return
        if (state.status === 'running') {
            setFFmpegInstall(state)
            window.clearTimeout(ffmpegPoll.current)
            ffmpegPoll.current = window.setTimeout(() => {
                GetFFmpegInstallState().then(followFFmpegInstall).catch(failFFmpegInstall)
            }, FFMPEG_POLL_INTERVAL)
            return
        }
        if (state.status === 'failed') {
            failFFmpegInstall(state.error)
            return
        }
        setFFmpegInstall(null)
        setFFmpegCheck(null)
        setFFmpegResult(t(state.upToDate ? 'dep.ffmpegUpToDate' : 'dep.ffmpegInstalled', {version: state.version}))
        void refresh()
    }

    const installFFmpeg = async () => {
        setFFmpegResult('')
        setFFmpegFailed(false)
        setFFmpegInstall({status: 'running', stage: 'preparing', version: '', percent: 0, upToDate: false, error: ''})
        try {
            await InstallFFmpeg()
            followFFmpegInstall(await GetFFmpegInstallState())
        } catch (error) { failFFmpegInstall(error) }
    }

    const checkFFmpegVersion = async () => {
        setActivity('ffmpegCheck')
        setFFmpegCheck(null)
        setFFmpegResult('')
        try { setFFmpegCheck(await CheckFFmpegVersion()) }
        catch (error) { setFFmpegResult(t('dep.ytdlpCheckFailed') + errorDetail(error)) }
        finally { setActivity(null) }
    }

    const ffmpegProgress = ffmpegInstall && {
        percent: ffmpegInstall.percent,
        label: t(
            ffmpegInstall.stage === 'downloading' ? 'dep.ffmpegDownloading'
                : ffmpegInstall.stage === 'installing' ? 'dep.ffmpegInstalling' : 'dep.ffmpegPreparing',
            {version: ffmpegInstall.version, percent: ffmpegInstall.percent},
        ),
    }

    const ytdlpMissing = !!status && !status.ytdlp.found

    const checkVersion = async () => {
        setActivity('check')
        setVersionCheck(null)
        setYtdlpResult('')
        try { setVersionCheck(await CheckYtDlpVersion()) }
        catch (error) { setYtdlpResult(t('dep.ytdlpCheckFailed') + errorDetail(error)) }
        finally { setActivity(null) }
    }

    const installOrUpdateYtDlp = async () => {
        const missing = ytdlpMissing
        setActivity('ytdlp')
        setYtdlpResult('')
        try {
            if (missing) {
                await InstallYtDlp()
                setYtdlpResult(t('ytdlp.installSuccess'))
            } else setYtdlpResult(await UpdateYtDlp() || t('ytdlp.updateSuccess'))
            setVersionCheck(null)
            onYtDlpUpdated()
            setStatus(await GetDepStatus())
        } catch (error) { setYtdlpResult(t(missing ? 'ytdlp.installFail' : 'ytdlp.updateFail') + errorDetail(error)) }
        finally { setActivity(null) }
    }

    const updateDeno = async () => {
        setActivity('deno')
        setDenoResult('')
        try {
            setDenoResult(await UpdateDeno() || t('dep.denoUpdateSuccess'))
            setStatus(await GetDepStatus())
        } catch (error) { setDenoResult(t('dep.denoUpdateFail') + errorDetail(error)) }
        finally { setActivity(null) }
    }

    return (
        <SettingsCard>
            <DependencyRow name={t('dep.ytdlp')} status={status?.ytdlp} result={ytdlpResult}
                badge={versionCheck && (
                    <Badge variant={versionCheck.isLatest ? 'secondary' : 'warning'}>
                        {versionCheck.isLatest ? t('dep.ytdlpLatest') : `${t('dep.ytdlpOutdated')} ${versionCheck.latestVersion}`}
                    </Badge>
                )}
                actions={(
                    <>
                        {!ytdlpMissing && (
                            <Button variant="ghost" onClick={() => void checkVersion()} disabled={activity !== null}>
                                {t(activity === 'check' ? 'dep.ytdlpCheckingVersion' : 'dep.ytdlpCheckVersion')}
                            </Button>
                        )}
                        <Button variant={ytdlpMissing ? 'default' : 'outline'} onClick={() => void installOrUpdateYtDlp()} disabled={activity !== null}>
                            {activity === 'ytdlp' ? t(ytdlpMissing ? 'ytdlp.installing' : 'settings.ytdlpUpdating') : t(ytdlpMissing ? 'dep.ffmpegInstall' : 'dep.update')}
                        </Button>
                    </>
                )}
                install={{
                    title: t('ytdlp.installGuide'),
                    commands: YTDLP_COMMANDS.map(([label, command]) => `${t(label)}: ${command}`),
                    note: backendMode === 'web' ? t('ytdlp.envHint') : undefined,
                }} />
            <DependencyRow name={t('dep.ffmpeg')} status={status?.ffmpeg} progress={ffmpegProgress || undefined} result={ffmpegResult}
                badge={ffmpegCheck && (
                    <Badge variant={ffmpegCheck.isLatest || ffmpegCheck.isDevelopment ? 'secondary' : 'warning'}>
                        {ffmpegCheck.isLatest ? t('dep.ytdlpLatest')
                            : ffmpegCheck.isDevelopment ? t('dep.ffmpegLatestRelease', {version: ffmpegCheck.latestVersion})
                                : `${t('dep.ytdlpOutdated')} ${ffmpegCheck.latestVersion}`}
                    </Badge>
                )}
                actions={(
                    <>
                        {status?.ffmpeg.found && (
                            <Button variant="ghost" onClick={() => void checkFFmpegVersion()} disabled={activity !== null || ffmpegInstall !== null}>
                                {t(activity === 'ffmpegCheck' ? 'dep.ytdlpCheckingVersion' : 'dep.ytdlpCheckVersion')}
                            </Button>
                        )}
                        <Button variant={status && !status.ffmpeg.found ? 'default' : 'outline'} onClick={() => void installFFmpeg()}
                            disabled={activity !== null || ffmpegInstall !== null || !status}>
                            {t(status && !status.ffmpeg.found ? 'dep.ffmpegInstall' : 'dep.ffmpegUpgrade')}
                        </Button>
                    </>
                )}
                install={ffmpegFailed ? {title: t('dep.ffmpegInstallGuide'), commands: [t('dep.ffmpegWindows'), t('dep.ffmpegMac')]} : undefined} />
            <DependencyRow name={`${t('dep.jsRuntime')} (${status?.jsRuntimeName || 'Deno / Node'})`} status={status?.jsRuntime} result={denoResult}
                install={{title: t('dep.denoInstallGuide'), commands: [t('dep.denoWindows'), t('dep.denoMac')]}}
                actions={(
                    <Button variant="outline" onClick={() => void updateDeno()} disabled={activity !== null}>
                        {t(activity === 'deno' ? 'dep.denoUpdating' : 'dep.denoManage')}
                    </Button>
                )} />
            <div className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                <Button variant="ghost" onClick={() => void refresh()} disabled={activity !== null}>
                    <RefreshCw aria-hidden="true" className={`size-4 ${activity === 'refresh' ? 'animate-spin' : ''}`} />
                    {t(activity === 'refresh' ? 'dep.checking' : 'dep.refresh')}
                </Button>
                {refreshError && <p role="alert" className="min-w-0 break-words text-[13px] text-destructive">{refreshError}</p>}
            </div>
        </SettingsCard>
    )
}
