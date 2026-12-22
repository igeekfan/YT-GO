import {useI18n} from '../../i18n/context'
import {backendMode, getWebConfig} from '../../lib/backend'
import {OutputFormatSelect} from '../download/DownloadOptionSelects'
import DirectoryInput from '../fields/DirectoryInput'
import NumberStepper from '../fields/NumberStepper'
import RateLimitInput from '../fields/RateLimitInput'
import FilenameCard from './FilenameCard'
import MediaSection from './MediaSection'
import QualitySelect from './QualitySelect'
import {SettingsCard, SettingsGroup, SettingsRow} from './SettingsLayout'
import type {SettingsSectionProps} from './types'

export default function DownloadSection({settings, onChange}: SettingsSectionProps) {
    const {t} = useI18n()
    const hasFixedDir = backendMode === 'web' && getWebConfig()?.hasFixedDir
    return (
        <>
            <SettingsGroup title={t('settings.group.defaults')}>
                <SettingsCard>
                    {!hasFixedDir && (
                        <SettingsRow label={t('outputDir.label')} htmlFor="settings-output-dir"
                            hint={t(backendMode === 'web' ? 'settings.outputDirWebHint' : 'settings.outputDirHint')}>
                            <DirectoryInput id="settings-output-dir" value={settings.outputDir} onChange={outputDir => onChange({outputDir})} />
                        </SettingsRow>
                    )}
                    <SettingsRow label={t('settings.quality.short')} hint={t('settings.qualityHint')} htmlFor="settings-quality">
                        <QualitySelect id="settings-quality" value={settings.quality} onChange={quality => onChange({quality})} />
                    </SettingsRow>
                    <SettingsRow label={t('settings.mergeOutputFormat')} hint={t('settings.mergeOutputFormatHint')} htmlFor="settings-container">
                        <OutputFormatSelect id="settings-container" audio={false} value={settings.mergeOutputFormat} className="sm:w-45"
                            onChange={format => onChange({mergeOutputFormat: !format || format === 'auto' ? '' : format})} />
                    </SettingsRow>
                    <SettingsRow label={t('settings.audioFormat')} hint={t('settings.audioFormatHint')} htmlFor="settings-audio-format">
                        <OutputFormatSelect id="settings-audio-format" audio value={settings.audioFormat} className="sm:w-45"
                            onChange={format => onChange({audioFormat: !format || format === 'default' ? '' : format})} />
                    </SettingsRow>
                </SettingsCard>
                <FilenameCard value={settings.filenameTemplate || ''} extension={settings.mergeOutputFormat || 'mp4'}
                    onChange={filenameTemplate => onChange({filenameTemplate})} />
            </SettingsGroup>
            <SettingsGroup title={t('settings.group.media')}>
                <MediaSection value={settings} onChange={onChange} />
            </SettingsGroup>
            <SettingsGroup title={t('settings.group.queue')}>
                <SettingsCard>
                    <SettingsRow label={t('settings.maxConcurrent')} hint={t('settings.maxConcurrentHint')}>
                        <NumberStepper label={t('settings.maxConcurrent')} value={settings.maxConcurrent} min={1} max={10}
                            onChange={maxConcurrent => onChange({maxConcurrent})} />
                    </SettingsRow>
                    <SettingsRow label={t('settings.rateLimit')} hint={t('settings.rateLimitHint')} htmlFor="settings-rate-limit">
                        <RateLimitInput id="settings-rate-limit" value={settings.rateLimit} onChange={rateLimit => onChange({rateLimit})} />
                    </SettingsRow>
                </SettingsCard>
            </SettingsGroup>
        </>
    )
}
