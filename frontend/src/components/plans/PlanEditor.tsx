import {useId, useState} from 'react'
import {useI18n} from '../../i18n/context'
import {AUTO_APPLY_KINDS, isNameTaken} from '../../lib/downloadProfiles'
import type {DownloadProfile, Settings} from '../../types'
import {OutputFormatSelect} from '../download/DownloadOptionSelects'
import DirectoryInput from '../fields/DirectoryInput'
import FilenameCard from '../settings/FilenameCard'
import MediaSection from '../settings/MediaSection'
import QualitySelect from '../settings/QualitySelect'
import {SettingsCard, SettingsGroup, SettingsRow} from '../settings/SettingsLayout'
import {Input} from '@/components/ui/input'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'

// Radix does not allow an empty value for an option.
const MANUAL = 'manual'

interface Props {
    plan: DownloadProfile
    plans: DownloadProfile[]
    settings: Settings
    hasFixedDir: boolean
    onChange: (plan: DownloadProfile) => void
}

export default function PlanEditor({plan, plans, settings, hasFixedDir, onChange}: Props) {
    const {t} = useI18n()
    const id = useId()
    const [name, setName] = useState(plan.name)
    const change = (patch: Partial<DownloadProfile>) => onChange({...plan, ...patch})
    const nameError = !name.trim() ? 'profile.nameRequired' : isNameTaken(plans, name, plan.id) ? 'profile.nameTaken' : ''
    const audio = plan.quality === 'audio'

    const rename = (value: string) => {
        setName(value)
        // A name that cannot be saved stays in the field until it is fixed.
        if (value.trim() && !isNameTaken(plans, value, plan.id)) change({name: value.trim()})
    }

    return (
        <div className="flex flex-col gap-5">
            <SettingsCard>
                <SettingsRow label={t('profile.name')} htmlFor={`${id}-name`}>
                    <div className="w-full min-w-0">
                        <Input id={`${id}-name`} maxLength={80} value={name} aria-invalid={!!nameError} aria-describedby={nameError ? `${id}-name-error` : undefined}
                            onChange={event => rename(event.target.value)} onBlur={() => setName(plan.name)} />
                        {nameError && <p id={`${id}-name-error`} role="alert" className="mt-1.5 text-[13px] text-destructive">{t(nameError)}</p>}
                    </div>
                </SettingsRow>
                <SettingsRow label={t('profile.autoApply')} hint={t('profile.autoApplyHint')} htmlFor={`${id}-auto`}>
                    <Select value={plan.autoApply || MANUAL} onValueChange={value => change({autoApply: value === MANUAL ? '' : value})}>
                        <SelectTrigger id={`${id}-auto`}><SelectValue /></SelectTrigger>
                        <SelectContent>
                            <SelectItem value={MANUAL}>{t('profile.auto.manual')}</SelectItem>
                            {AUTO_APPLY_KINDS.map(kind => <SelectItem key={kind} value={kind}>{t(`profile.auto.${kind}`)}</SelectItem>)}
                        </SelectContent>
                    </Select>
                </SettingsRow>
            </SettingsCard>
            <SettingsGroup title={t('profile.group.files')}>
                <SettingsCard>
                    <SettingsRow label={t('settings.quality.short')} htmlFor={`${id}-quality`}>
                        <QualitySelect id={`${id}-quality`} value={plan.quality} onChange={quality => change({quality})} />
                    </SettingsRow>
                    <SettingsRow label={t(audio ? 'settings.audioFormat' : 'settings.mergeOutputFormat')} htmlFor={`${id}-format`}>
                        <OutputFormatSelect id={`${id}-format`} audio={audio} value={audio ? plan.audioFormat : plan.videoContainer} className="sm:w-45"
                            onChange={format => change(audio ? {audioFormat: format ?? 'default'} : {videoContainer: format ?? 'auto'})} />
                    </SettingsRow>
                    {!hasFixedDir && (
                        <SettingsRow label={t('outputDir.label')} hint={t('profile.directoryHint')} htmlFor={`${id}-directory`}>
                            <DirectoryInput id={`${id}-directory`} value={plan.outputDir} placeholder={settings.outputDir || undefined}
                                fallbackPath={settings.outputDir} onChange={outputDir => change({outputDir})} />
                        </SettingsRow>
                    )}
                </SettingsCard>
                <FilenameCard value={plan.filenameTemplate} onChange={filenameTemplate => change({filenameTemplate})}
                    extension={audio ? (plan.audioFormat === 'default' ? 'mp3' : plan.audioFormat) : plan.videoContainer === 'auto' ? 'mp4' : plan.videoContainer} />
            </SettingsGroup>
            <SettingsGroup title={t('settings.group.media')}>
                <MediaSection onChange={change} value={{
                    writeSubtitles: plan.writeSubtitles,
                    subtitleLangs: plan.subtitleLangs,
                    embedSubtitles: plan.embedSubtitles,
                    // Plans from older versions lack these and follow the app settings.
                    embedChapters: plan.embedChapters ?? settings.embedChapters,
                    sponsorBlock: plan.sponsorBlock ?? settings.sponsorBlock,
                    saveThumbnail: plan.saveThumbnail ?? settings.saveThumbnail,
                    saveDescription: plan.saveDescription ?? settings.saveDescription,
                }} />
            </SettingsGroup>
        </div>
    )
}
