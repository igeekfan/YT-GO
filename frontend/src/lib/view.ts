import {createContext, useContext} from 'react'

export const VIEWS = ['download', 'tasks', 'plans', 'network', 'settings'] as const
export type View = (typeof VIEWS)[number]
export const SETTINGS_TABS = ['general', 'download', 'deps', 'about'] as const
export type SettingsTab = (typeof SETTINGS_TABS)[number]

interface AppShell {
    navigate: (view: View) => void
    openSettings: (tab: SettingsTab) => void
    openTask: (id: string | null) => void
    toggleLogs: () => void
    openGuide: () => void
}

const noop = () => {}

export const AppShellContext = createContext<AppShell>({
    navigate: noop, openSettings: noop, openTask: noop, toggleLogs: noop, openGuide: noop,
})

export function useAppShell() {
    return useContext(AppShellContext)
}
