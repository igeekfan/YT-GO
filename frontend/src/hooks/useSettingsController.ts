import {useCallback, useEffect, useRef, useState} from 'react'
import {ApplySettingsPatch, SettingsPatch} from '../lib/backend'
import {useI18n, type Lang} from '../i18n/context'
import {EMPTY_DOWNLOAD_PROFILES} from '../lib/downloadProfiles'
import {useLatestValueSaver} from '../lib/useLatestValueSaver'
import {toastError} from '../lib/errorMessage'
import type {DownloadProfiles, Settings} from '../types'
import {toast} from 'sonner'

export type Theme = 'dark' | 'light'

function mergeSettingsPatches(current: SettingsPatch, next: SettingsPatch): SettingsPatch {
    return {...current, ...next}
}

export function useSettingsController() {
    const {t, lang, setLang} = useI18n()
    const [theme, setTheme] = useState<Theme>(() => {
        const saved = localStorage.getItem('YT-GOto-theme') as Theme | null
        if (saved) return saved
        return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
    })
    const [currentSettings, setCurrentSettings] = useState<Settings | null>(null)
    const currentSettingsRef = useRef<Settings | null>(null)
    const settingsWrites = useRef(Promise.resolve())
    const [savingDownloadProfiles, setSavingDownloadProfiles] = useState(false)
    const [notificationsEnabled, setNotificationsEnabled] = useState(false)
    const downloadProfiles = currentSettings?.downloadProfiles ?? EMPTY_DOWNLOAD_PROFILES

    useEffect(() => {
        const root = document.documentElement
        if (theme === 'dark') root.classList.add('dark')
        else root.classList.remove('dark')
        localStorage.setItem('YT-GOto-theme', theme)
    }, [theme])

    const applySettingsToUI = useCallback((settings: Settings) => {
        currentSettingsRef.current = settings
        setCurrentSettings(settings)
        if (settings.theme) setTheme(settings.theme as Theme)
        if (settings.language) setLang(settings.language as Lang)
        setNotificationsEnabled(settings.notifications || false)
    }, [setLang])

    const handleSettingsSaved = useCallback((settings: Settings) => {
        applySettingsToUI(settings)
    }, [applySettingsToUI])

    const queueWrite = useCallback(<T,>(write: () => Promise<T>) => {
        const result = settingsWrites.current.then(write)
        settingsWrites.current = result.then(() => undefined, () => undefined)
        return result
    }, [])
    const writeSettings = useCallback((patch: SettingsPatch) => queueWrite(() => ApplySettingsPatch(patch)), [queueWrite])

    const {schedule: saveSettingsLatest, flush: flushSettings} = useLatestValueSaver<SettingsPatch, Settings>({
        save: writeSettings,
        onSaved: handleSettingsSaved,
        mergePending: mergeSettingsPatches,
        onError: error => {
            console.error('Failed to save settings:', error)
            toastError(t('settings.saveFailed'), error)
        },
    })

    const stageSettingsSave = useCallback((settings: Settings) => {
        const previous = currentSettingsRef.current
        if (!previous) return
        const next = {...settings, downloadProfiles: previous.downloadProfiles}
        currentSettingsRef.current = next
        setCurrentSettings(next)
        const patch = Object.keys(next).reduce<SettingsPatch>((changes, key) => {
            const typedKey = key as keyof Settings
            if (next[typedKey] !== previous[typedKey]) {
                changes[typedKey] = next[typedKey] as never
            }
            return changes
        }, {})
        if (Object.keys(patch).length > 0) saveSettingsLatest(patch)
    }, [saveSettingsLatest])

    /** The update runs once earlier writes are done, so it never brings back an older list. */
    const saveDownloadProfiles = useCallback(async (update: (current: DownloadProfiles) => DownloadProfiles) => {
        setSavingDownloadProfiles(true)
        try {
            await flushSettings()
            await queueWrite(async () => {
                const profiles = update(currentSettingsRef.current?.downloadProfiles ?? EMPTY_DOWNLOAD_PROFILES)
                const selected = profiles.items?.some(item => item.id === profiles.selectedId)
                const saved = await ApplySettingsPatch({downloadProfiles: {...profiles, selectedId: selected ? profiles.selectedId : ''}})
                const next = {...(currentSettingsRef.current ?? saved), downloadProfiles: saved.downloadProfiles}
                currentSettingsRef.current = next
                setCurrentSettings(next)
            })
        } finally {
            setSavingDownloadProfiles(false)
        }
    }, [flushSettings, queueWrite])

    const changeSettings = useCallback((patch: Partial<Settings>) => {
        if (patch.theme) setTheme(patch.theme as Theme)
        if (patch.language) setLang(patch.language as Lang)
        const current = currentSettingsRef.current
        if (current) stageSettingsSave({...current, ...patch})
    }, [setLang, stageSettingsSave])

    const handleQuickThemeToggle = useCallback(() => {
        changeSettings({theme: theme === 'dark' ? 'light' : 'dark'})
    }, [changeSettings, theme])

    const sendNotification = useCallback((title: string, body: string) => {
        if (notificationsEnabled) toast.success(title, {description: body})
    }, [notificationsEnabled])

    // The guide can be opened again later, so it saves only the settings that it shows.
    const saveSetupSettings = useCallback(async (patch: SettingsPatch) => {
        await flushSettings()
        applySettingsToUI(await writeSettings(patch))
    }, [applySettingsToUI, flushSettings, writeSettings])

    return {
        theme,
        setTheme,
        lang,
        setLang,
        currentSettings,
        downloadProfiles,
        savingDownloadProfiles,
        saveDownloadProfiles,
        applySettingsToUI,
        handleSettingsSaved,
        changeSettings,
        flushSettings,
        handleQuickThemeToggle,
        sendNotification,
        saveSetupSettings,
    }
}

export type SettingsController = ReturnType<typeof useSettingsController>
