import {useState} from 'react'
import {toast} from 'sonner'
import type {AppUpdate} from '../../hooks/useAppUpdate'
import type {SettingsController} from '../../hooks/useSettingsController'
import {useSettingsForm} from '../../hooks/useSettingsForm'
import {useI18n} from '../../i18n/context'
import {GetSettings, ResetSettings} from '../../lib/backend'
import {toastError} from '../../lib/errorMessage'
import {SETTINGS_TABS, type SettingsTab} from '../../lib/view'
import PageLayout from '../app/PageLayout'
import AboutSection from './AboutSection'
import DependenciesSection from './DependenciesSection'
import DownloadSection from './DownloadSection'
import GeneralSection from './GeneralSection'
import {SegmentedControl} from '@/components/ui/segmented-control'

interface Props {
    tab: SettingsTab
    onTabChange: (tab: SettingsTab) => void
    settings: SettingsController
    appUpdate: AppUpdate
    onYtDlpUpdated: () => void
}

export default function SettingsPage({tab, onTabChange, settings, appUpdate, onYtDlpUpdated}: Props) {
    const {t} = useI18n()
    const {form, change, replace} = useSettingsForm(settings)
    const [resetting, setResetting] = useState(false)

    const reset = async () => {
        setResetting(true)
        try {
            await settings.flushSettings()
            await ResetSettings()
            const next = await GetSettings()
            settings.handleSettingsSaved(next)
            replace(next)
            toast.success(t('settings.resetSuccess'))
        } catch (error) {
            toastError(t('settings.resetFailed'), error)
        } finally {
            setResetting(false)
        }
    }

    return (
        <PageLayout title={t('nav.settings')} className="max-w-[816px]">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <SegmentedControl<SettingsTab> label={t('settings.sections')} value={tab} onChange={onTabChange} className="max-sm:w-full"
                    options={SETTINGS_TABS.map(value => ({value, label: t(`settings.tab.${value}`)}))} />
                <span className="text-[13px] text-muted-foreground">{t('settings.autoSave')}</span>
            </div>
            {form && (
                <div className="flex flex-col gap-5">
                    {tab === 'general' && <GeneralSection settings={form} onChange={change} />}
                    {tab === 'download' && <DownloadSection settings={form} onChange={change} />}
                    {tab === 'deps' && <DependenciesSection onYtDlpUpdated={onYtDlpUpdated} />}
                    {tab === 'about' && (
                        <AboutSection appUpdate={appUpdate} resetting={resetting} resetDisabled={settings.savingDownloadProfiles} onReset={() => void reset()} />
                    )}
                </div>
            )}
        </PageLayout>
    )
}
