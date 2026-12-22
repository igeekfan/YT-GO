import {lazy, Suspense, useMemo, useState} from 'react'
import {useAuthStatus} from './hooks/useAuthStatus'
import {useSettingsController} from './hooks/useSettingsController'
import {useAppBootstrap} from './hooks/useAppBootstrap'
import {useDownloadFeed} from './hooks/useDownloadFeed'
import {useAppUpdate} from './hooks/useAppUpdate'
import {useMediaDownload} from './hooks/useMediaDownload'
import {useViewHistory} from './hooks/useViewHistory'
import {useI18n} from './i18n/context'
import {getWebConfig} from './lib/backend'
import {drawsTitleBar} from './lib/desktop_window'
import {isActiveTask} from './lib/tasks'
import {AppShellContext, type SettingsTab} from './lib/view'
import AuthBoundary from './components/app/AuthBoundary'
import AppNav from './components/app/AppNav'
import LogDrawer from './components/app/LogDrawer'
import TitleActions from './components/app/TitleActions'
import TitleRow from './components/app/TitleRow'
import UpdateDialog from './components/app/UpdateDialog'
import DownloadPage from './components/download/DownloadPage'

const TasksPage = lazy(() => import('./components/tasks/TasksPage'))
const PlansPage = lazy(() => import('./components/plans/PlansPage'))
const NetworkPage = lazy(() => import('./components/settings/NetworkPage'))
const SettingsPage = lazy(() => import('./components/settings/SettingsPage'))
const SetupWizard = lazy(() => import('./components/SetupWizard'))

function App() {
    const {t} = useI18n()
    const settings = useSettingsController()
    const auth = useAuthStatus()
    const bootstrap = useAppBootstrap(auth.status, settings.applySettingsToUI)
    const downloadFeed = useDownloadFeed(auth.status, settings.sendNotification)
    const activeCount = downloadFeed.downloads.filter(isActiveTask).length
    const appUpdate = useAppUpdate(auth.status, activeCount)
    const {view, navigate} = useViewHistory()
    const [settingsTab, setSettingsTab] = useState<SettingsTab>('general')
    const [openTaskId, setOpenTaskId] = useState<string | null>(null)
    const [logsOpen, setLogsOpen] = useState(false)
    const {openSetupWizard} = bootstrap
    const titleActions = <TitleActions appUpdate={appUpdate} theme={settings.theme} onToggleTheme={settings.handleQuickThemeToggle} />
    const titlePath = [t(`nav.${view}`), ...view === 'settings' ? [t(`settings.tab.${settingsTab}`)] : []]
    const current = settings.currentSettings
    const media = useMediaDownload({
        settings: current,
        profiles: settings.downloadProfiles,
        onSaveProfiles: settings.saveDownloadProfiles,
        hasFixedDir: getWebConfig()?.hasFixedDir ?? false,
    })

    const shell = useMemo(() => ({
        navigate,
        openSettings: (tab: SettingsTab) => {
            setSettingsTab(tab)
            navigate('settings')
        },
        openTask: (id: string | null) => {
            setOpenTaskId(id)
            navigate('tasks')
        },
        toggleLogs: () => setLogsOpen(open => !open),
        openGuide: openSetupWizard,
    }), [navigate, openSetupWizard])

    return (
        <AuthBoundary status={auth.status} onRetry={auth.retry} onAuthenticated={auth.markAuthenticated}>
            <AppShellContext.Provider value={shell}>
                <div className="flex h-dvh flex-col overflow-hidden bg-background sidebar:flex-row">
                    <AppNav
                        view={view}
                        activeCount={activeCount}
                        needsCookies={!!current && !current.cookiesFile && !current.cookiesFrom}
                        updateVersion={appUpdate.info?.hasUpdate ? appUpdate.info.latestVersion : undefined}
                        logsOpen={logsOpen}
                        actions={titleActions}
                    />
                    <main className="flex min-h-0 min-w-0 flex-1 flex-col">
                        <TitleRow path={titlePath} actions={titleActions} />
                        {/* A new key starts every page at the top. The size container lets a page use the visible height (cqh). */}
                        <div key={view} className={`min-h-0 flex-1 overflow-y-auto [container-type:size] ${drawsTitleBar ? 'mr-2' : ''}`}>
                            <Suspense fallback={null}>
                                {view === 'download' && (
                                    <DownloadPage
                                        ytdlpMissing={bootstrap.ytdlpMissing}
                                        settings={settings}
                                        media={media}
                                        downloads={downloadFeed.downloads}
                                    />
                                )}
                                {view === 'tasks' && (
                                    <TasksPage settings={current} plans={settings.downloadProfiles.items ?? []} downloads={downloadFeed.downloads} logs={downloadFeed.taskLogs}
                                        openTaskId={openTaskId} onRemoved={downloadFeed.removeDownloads} />
                                )}
                                {view === 'plans' && current && <PlansPage settings={settings} onUsePlan={media.applyPlan} />}
                                {view === 'network' && <NetworkPage settings={settings} />}
                                {view === 'settings' && (
                                    <SettingsPage tab={settingsTab} onTabChange={setSettingsTab} settings={settings} appUpdate={appUpdate}
                                        onYtDlpUpdated={bootstrap.recheckYtDlp} />
                                )}
                            </Suspense>
                        </div>
                        {logsOpen && <LogDrawer logs={downloadFeed.consoleLogs} onClear={downloadFeed.clearConsole} onClose={() => setLogsOpen(false)} />}
                    </main>
                </div>

                <UpdateDialog appUpdate={appUpdate} />
                {bootstrap.setupMode && (
                    <Suspense fallback={null}>
                        <SetupWizard settings={settings} closable={bootstrap.setupMode === 'reopened'}
                            onYtDlpUpdated={bootstrap.recheckYtDlp} onClose={bootstrap.closeSetupWizard} />
                    </Suspense>
                )}
            </AppShellContext.Provider>
        </AuthBoundary>
    )
}

export default App
