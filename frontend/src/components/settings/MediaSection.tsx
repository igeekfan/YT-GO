import {useId} from 'react'
import {useI18n} from '../../i18n/context'
import type {Settings} from '../../types'
import SubtitleLanguagesInput from '../fields/SubtitleLanguagesInput'
import {SettingsCard, SettingsRow, SettingsSwitchRow} from './SettingsLayout'

/** Options that the app settings and a plan have in common. */
export type MediaOptions = Pick<Settings, 'writeSubtitles' | 'subtitleLangs' | 'embedSubtitles' | 'embedChapters' | 'sponsorBlock' | 'saveThumbnail' | 'saveDescription'>

interface Props {
    value: MediaOptions
    onChange: (patch: Partial<MediaOptions>) => void
}

export default function MediaSection({value, onChange}: Props) {
    const {t} = useI18n()
    const id = useId()
    return (
        <SettingsCard>
            <SettingsSwitchRow label={t('settings.writeSubtitles')} checked={value.writeSubtitles}
                onChange={writeSubtitles => onChange({writeSubtitles})} />
            {value.writeSubtitles && (
                <>
                    <SettingsRow label={t('settings.subtitleLangs')} hint={t('subtitleLangs.hint')} htmlFor={id}>
                        <SubtitleLanguagesInput id={id} value={value.subtitleLangs} onChange={subtitleLangs => onChange({subtitleLangs})} />
                    </SettingsRow>
                    <SettingsSwitchRow label={t('settings.embedSubtitles')} checked={value.embedSubtitles}
                        onChange={embedSubtitles => onChange({embedSubtitles})} />
                </>
            )}
            <SettingsSwitchRow label={t('settings.embedChapters')} checked={value.embedChapters}
                onChange={embedChapters => onChange({embedChapters})} />
            <SettingsSwitchRow label={t('settings.sponsorBlock')} hint={t('settings.sponsorBlockHint')} checked={value.sponsorBlock}
                onChange={sponsorBlock => onChange({sponsorBlock})} />
            <SettingsSwitchRow label={t('settings.saveThumbnail')} checked={value.saveThumbnail}
                onChange={saveThumbnail => onChange({saveThumbnail})} />
            <SettingsSwitchRow label={t('settings.saveDescription')} checked={value.saveDescription}
                onChange={saveDescription => onChange({saveDescription})} />
        </SettingsCard>
    )
}
