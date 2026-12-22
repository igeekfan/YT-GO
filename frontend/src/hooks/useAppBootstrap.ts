import {useCallback, useEffect, useState} from 'react'
import {
    backendMode,
    CheckYtDlp,
    fetchWebConfig,
    GetSettings,
    IsFirstRun,
} from '../lib/backend'
import {AuthStatus} from '../lib/auth'
import {Settings} from '../types'

export function useAppBootstrap(authStatus: AuthStatus, applySettings: (settings: Settings) => void) {
    const [ytdlpMissing, setYtdlpMissing] = useState(false)
    const [setupMode, setSetupMode] = useState<'first' | 'reopened' | null>(null)

    useEffect(() => {
        if (authStatus !== 'ready') return
        let active = true

        const initialize = async () => {
            const [, statusResult, settingsResult] = await Promise.allSettled([
                backendMode === 'web' ? fetchWebConfig() : Promise.resolve(null),
                CheckYtDlp(),
                GetSettings(),
            ])
            if (!active) return

            setYtdlpMissing(statusResult.status === 'rejected' || !statusResult.value.available)

            if (settingsResult.status === 'fulfilled') {
                const settings = settingsResult.value
                applySettings(settings)
            }

            if (backendMode === 'desktop') {
                try {
                    const firstRun = await IsFirstRun()
                    if (!active) return
                    if (firstRun) setSetupMode('first')
                } catch {
                    if (active) setSetupMode('first')
                }
            }
        }

        void initialize()
        return () => { active = false }
    }, [authStatus, applySettings])

    const recheckYtDlp = useCallback(() => {
        void CheckYtDlp().then(status => setYtdlpMissing(!status.available))
    }, [])

    const openSetupWizard = useCallback(() => setSetupMode('reopened'), [])
    const closeSetupWizard = useCallback(() => setSetupMode(null), [])

    return {
        ytdlpMissing,
        setupMode,
        recheckYtDlp,
        openSetupWizard,
        closeSetupWizard,
    }
}

export type AppBootstrap = ReturnType<typeof useAppBootstrap>
