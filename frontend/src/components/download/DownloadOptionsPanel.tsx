import {useId} from 'react'
import {Search} from 'lucide-react'
import type {MediaDownloadController} from '../../hooks/useMediaDownload'
import {getSubtitleSelectionKey, isAudioDownload, type DownloadOptionKey} from '../../lib/downloadComposer'
import {useI18n} from '../../i18n/context'
import DirectoryInput from '../fields/DirectoryInput'
import FilenameTemplateInput from '../fields/FilenameTemplateInput'
import SubtitleLanguagesInput from '../fields/SubtitleLanguagesInput'
import {SettingsRow, SettingsSwitchRow} from '../settings/SettingsLayout'
import {OutputFormatSelect} from './DownloadOptionSelects'
import FormatSelector from './FormatSelector'
import {Badge} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Checkbox} from '@/components/ui/checkbox'
import {InputGroup, InputGroupInput} from '@/components/ui/input-group'

interface Props {
    media: MediaDownloadController
    hasFixedDir: boolean
    savingPlan: boolean
}

export default function DownloadOptionsPanel({media, hasFixedDir, savingPlan}: Props) {
    const {t} = useI18n()
    const id = useId()
    const {videoInfo, task, setTaskOption, isWechatChannelsVideo, subtitleSearch, selectedSubtitleLangs, setSelectedSubtitleLangs} = media
    const audio = isAudioDownload(media.isList ? task.quality : media.resolveQuality())
    const query = subtitleSearch.trim().toLowerCase()
    const subtitles = videoInfo?.subtitles?.filter(({name, code}) => `${name || ''} ${code}`.toLowerCase().includes(query)) ?? []

    const optionRow = (key: DownloadOptionKey, label: string, hint?: string) => (
        <SettingsSwitchRow label={t(label)} hint={hint && t(hint)} checked={task.options[key]}
            onChange={checked => media.setDownloadOption(key, checked)} />
    )

    const selectSubtitle = (key: string, selected: boolean) => {
        setSelectedSubtitleLangs(current => {
            const next = new Set(current)
            if (selected) next.add(key)
            else next.delete(key)
            return next
        })
    }

    return (
        <div className="divide-y border-t">
            {!hasFixedDir && (
                <SettingsRow label={t('outputDir.label')} hint={t('downloadOpt.onlyThisTime')} htmlFor={`${id}-directory`}>
                    <DirectoryInput id={`${id}-directory`} value={task.outputDir}
                        placeholder={media.hasMixedPlans ? t('outputDir.mixed') : undefined} onChange={value => setTaskOption('outputDir', value)} />
                </SettingsRow>
            )}
            {videoInfo && <FormatSelector media={media} />}
            {!isWechatChannelsVideo && (
                <SettingsRow label={t(audio ? 'settings.audioFormat' : 'settings.mergeOutputFormat')} htmlFor={`${id}-format`}>
                    <OutputFormatSelect id={`${id}-format`} audio={audio} value={audio ? task.audioFormat : task.videoContainer}
                        allowAppDefault onChange={value => setTaskOption(audio ? 'audioFormat' : 'videoContainer', value)} />
                </SettingsRow>
            )}
            <SettingsRow label={t('downloadOpt.filenameTemplate')} hint={t('downloadOpt.filenameTemplateHelp')} htmlFor={`${id}-filename`}>
                <FilenameTemplateInput id={`${id}-filename`} value={task.filenameTemplate} onChange={value => setTaskOption('filenameTemplate', value)} />
            </SettingsRow>
            {!isWechatChannelsVideo && (
                <>
                    {optionRow('writeSubtitles', 'downloadOpt.writeSubtitles')}
                    {task.options.writeSubtitles && (
                        <>
                            <SettingsRow label={t('settings.subtitleLangs')} hint={t('subtitleLangs.hint')} htmlFor={`${id}-languages`}>
                                <SubtitleLanguagesInput id={`${id}-languages`} value={task.subtitleLangs} onChange={value => {
                                    setSelectedSubtitleLangs(new Set())
                                    setTaskOption('subtitleLangs', value)
                                }} />
                            </SettingsRow>
                            {media.hasAvailableSubtitles && (
                                <div className="space-y-2.5 px-4.5 py-3.5">
                                    <div>
                                        <div className="text-sm font-medium">{t('downloadOpt.subtitleTracks')}</div>
                                        <div className="text-[13px] text-muted-foreground">{t('downloadOpt.subtitleTracksHint')}</div>
                                    </div>
                                    <InputGroup>
                                        <Search aria-hidden="true" />
                                        <InputGroupInput value={subtitleSearch} aria-label={t('downloadOpt.subtitleSearch')} placeholder={t('downloadOpt.subtitleSearch')}
                                            onChange={event => media.setSubtitleSearch(event.target.value)} />
                                    </InputGroup>
                                    <div className="max-h-48 overflow-y-auto rounded-xl border p-1">
                                        {subtitles.map(subtitle => {
                                            const key = getSubtitleSelectionKey(subtitle)
                                            return (
                                                <label key={key} className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-sm hover:bg-accent max-sm:min-h-11">
                                                    <Checkbox checked={selectedSubtitleLangs.has(key)} onCheckedChange={checked => selectSubtitle(key, checked === true)} />
                                                    <span className="min-w-0 flex-1 truncate">{subtitle.name || subtitle.code}</span>
                                                    <Badge variant="secondary">{t(subtitle.auto ? 'downloadOpt.subtitleAuto' : 'downloadOpt.subtitleManual')}</Badge>
                                                </label>
                                            )
                                        })}
                                    </div>
                                </div>
                            )}
                            {optionRow('embedSubtitles', 'downloadOpt.embedSubtitles')}
                        </>
                    )}
                    {optionRow('embedChapters', 'downloadOpt.embedChapters')}
                    {optionRow('sponsorBlock', 'downloadOpt.sponsorBlock', 'downloadOpt.sponsorBlockDesc')}
                </>
            )}
            {optionRow('saveThumbnail', 'downloadOpt.saveThumbnail')}
            {optionRow('saveDescription', 'downloadOpt.saveDescription')}
            <SettingsRow label={t('profile.saveCurrent')} hint={t('profile.saveCurrentHint')}>
                <Button variant="outline" disabled={savingPlan || !task.quality || media.hasMixedPlans} onClick={() => void media.savePlan()}>
                    {t('profile.saveAs')}
                </Button>
            </SettingsRow>
            {media.hasTaskOverrides && (
                <div className="px-3 py-2.5">
                    <Button variant="ghost" onClick={media.resetTaskOptions}>{t('download.resetTaskOptions')}</Button>
                </div>
            )}
        </div>
    )
}
