import {LANGUAGES, useI18n} from '../../i18n/context'
import {SegmentedControl} from '@/components/ui/segmented-control'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'
import {SettingsCard, SettingsRow, SettingsSwitchRow} from './SettingsLayout'
import type {SettingsSectionProps} from './types'

export default function GeneralSection({settings, onChange}: SettingsSectionProps) {
    const {t, lang} = useI18n()
    return (
        <SettingsCard>
            <SettingsRow label={t('settings.theme')}>
                <SegmentedControl label={t('settings.theme')} value={settings.theme} onChange={theme => onChange({theme})} className="max-sm:w-full"
                    options={[{value: 'light', label: t('app.theme.light')}, {value: 'dark', label: t('app.theme.dark')}]} />
            </SettingsRow>
            <SettingsRow label={t('settings.language')} htmlFor="settings-language">
                <Select value={settings.language || lang} onValueChange={language => onChange({language})}>
                    <SelectTrigger id="settings-language" className="sm:w-45"><SelectValue /></SelectTrigger>
                    <SelectContent>
                        {LANGUAGES.map(({code, label}) => <SelectItem key={code} value={code}>{label}</SelectItem>)}
                    </SelectContent>
                </Select>
            </SettingsRow>
            <SettingsSwitchRow label={t('settings.notifications')} hint={t('settings.notificationsHint')}
                checked={!!settings.notifications} onChange={notifications => onChange({notifications})} />
        </SettingsCard>
    )
}
