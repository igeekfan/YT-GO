import {useEffect, useId, useState} from 'react'
import {toast} from 'sonner'
import {useI18n} from '../../i18n/context'
import {GetDownloadRequest, RetryDownloadWith} from '../../lib/backend'
import {getDownloadDefaults, isAudioDownload} from '../../lib/downloadComposer'
import {getErrorMessage} from '../../lib/errorMessage'
import type {DownloadProfile, DownloadRequest, DownloadTask, Settings} from '../../types'
import {OutputFormatSelect} from '../download/DownloadOptionSelects'
import ErrorDetails from '../ErrorDetails'
import DirectoryInput from '../fields/DirectoryInput'
import FilenameTemplateInput from '../fields/FilenameTemplateInput'
import MediaSection, {type MediaOptions} from '../settings/MediaSection'
import QualitySelect from '../settings/QualitySelect'
import {SettingsCard, SettingsRow} from '../settings/SettingsLayout'
import {Button} from '@/components/ui/button'
import {Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'

interface Draft extends MediaOptions {
    outputDir: string
    quality: string
    filenameTemplate: string
    videoContainer?: string
    audioFormat?: string
}

function createDraft({outputDir, quality, options}: DownloadRequest, settings: Settings): Draft {
    const languages = [options?.subtitleLangs, options?.autoSubtitleLangs].flatMap(value => value?.split(',') ?? []).filter(Boolean)
    return {
        outputDir, quality,
        filenameTemplate: options?.filenameTemplate ?? '',
        videoContainer: options?.videoContainer || undefined,
        audioFormat: options?.audioFormat || undefined,
        writeSubtitles: options?.writeSubtitles ?? false,
        subtitleLangs: [...new Set(languages)].join(',') || settings.subtitleLangs,
        embedSubtitles: options?.embedSubtitles ?? false,
        embedChapters: options?.embedChapters ?? false,
        sponsorBlock: options?.sponsorBlock ?? false,
        saveThumbnail: options?.saveThumbnail ?? false,
        saveDescription: options?.saveDescription ?? false,
    }
}

function applyDraft(request: DownloadRequest, original: Draft, draft: Draft): DownloadRequest {
    const {outputDir, quality, subtitleLangs, ...options} = draft
    // Untouched subtitles keep their separate choice of manual and automatic ones.
    const sameSubtitles = draft.writeSubtitles === original.writeSubtitles && subtitleLangs === original.subtitleLangs
    return {
        ...request, outputDir: outputDir.trim(), quality,
        options: {
            ...request.options, ...options,
            ...!sameSubtitles && {writeManualSubs: undefined, writeAutoSubs: undefined, subtitleLangs, autoSubtitleLangs: subtitleLangs},
        },
    }
}

interface Props {
    task: DownloadTask
    settings: Settings
    plans: DownloadProfile[]
    hasFixedDir: boolean
    onClose: () => void
    onQueued: (id: string) => void
}

/** Changes the settings of one finished task and downloads it again. Plans and app settings stay as they are. */
export default function EditRetryDialog({task, settings, plans, hasFixedDir, onClose, onQueued}: Props) {
    const {t} = useI18n()
    const id = useId()
    const [request, setRequest] = useState<DownloadRequest | null>(null)
    const [draft, setDraft] = useState<Draft | null>(null)
    const [planId, setPlanId] = useState('')
    const [failure, setFailure] = useState('')
    const [starting, setStarting] = useState(false)

    useEffect(() => {
        let current = true
        GetDownloadRequest(task.id).then(loaded => {
            if (!current) return
            setRequest(loaded)
            setDraft(createDraft(loaded, settings))
        }).catch(error => { if (current) setFailure(getErrorMessage(error)) })
        return () => { current = false }
        // The dialog edits the settings as they were when it opened.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [task.id])

    const change = (patch: Partial<Draft>) => setDraft(current => current && {...current, ...patch})

    const applyPlan = (nextId: string) => {
        const plan = plans.find(item => item.id === nextId)
        if (!plan) return
        const {options, ...defaults} = getDownloadDefaults(settings, plan)
        setPlanId(nextId)
        change({...defaults, ...options})
    }

    const start = async () => {
        if (!request || !draft || starting) return
        setStarting(true)
        setFailure('')
        try {
            const newId = await RetryDownloadWith(task.id, applyDraft(request, createDraft(request, settings), draft))
            toast.success(t('toast.downloadQueued'))
            onQueued(newId)
        } catch (error) {
            setFailure(getErrorMessage(error))
            setStarting(false)
        }
    }

    const audio = !!draft && isAudioDownload(draft.quality)

    return (
        <Dialog open onOpenChange={open => { if (!open && !starting) onClose() }}>
            <DialogContent className="sm:max-w-[640px]">
                <DialogHeader>
                    <DialogTitle>{t('tasks.editRetry')}</DialogTitle>
                    <DialogDescription className="line-clamp-2 [overflow-wrap:anywhere]">{task.title || task.url}</DialogDescription>
                </DialogHeader>
                <DialogBody className="space-y-3.5">
                    {draft && request && (
                        <>
                            <SettingsCard>
                                {!hasFixedDir && (
                                    <SettingsRow label={t('outputDir.label')} hint={t('downloadOpt.onlyThisTime')} htmlFor={`${id}-directory`}>
                                        <DirectoryInput id={`${id}-directory`} value={draft.outputDir} fallbackPath={settings.outputDir}
                                            onChange={outputDir => change({outputDir})} />
                                    </SettingsRow>
                                )}
                                {plans.length > 0 && (
                                    <SettingsRow label={t('profile.apply')} htmlFor={`${id}-plan`}>
                                        <Select value={planId} onValueChange={applyPlan}>
                                            <SelectTrigger id={`${id}-plan`} className="sm:w-45"><SelectValue placeholder={t('tasks.keepSettings')} /></SelectTrigger>
                                            <SelectContent>
                                                {plans.map(plan => <SelectItem key={plan.id} value={plan.id}>{plan.name}</SelectItem>)}
                                            </SelectContent>
                                        </Select>
                                    </SettingsRow>
                                )}
                                <SettingsRow label={t('settings.quality.short')} htmlFor={`${id}-quality`}>
                                    <QualitySelect id={`${id}-quality`} value={draft.quality} customValue={request.quality} onChange={quality => change({quality})} />
                                </SettingsRow>
                                <SettingsRow label={t(audio ? 'settings.audioFormat' : 'settings.mergeOutputFormat')} htmlFor={`${id}-format`}>
                                    <OutputFormatSelect id={`${id}-format`} audio={audio} value={audio ? draft.audioFormat : draft.videoContainer}
                                        allowAppDefault className="sm:w-45" onChange={format => change(audio ? {audioFormat: format} : {videoContainer: format})} />
                                </SettingsRow>
                                <SettingsRow label={t('downloadOpt.filenameTemplate')} hint={t('downloadOpt.filenameTemplateHelp')} htmlFor={`${id}-filename`}>
                                    <FilenameTemplateInput id={`${id}-filename`} value={draft.filenameTemplate} onChange={filenameTemplate => change({filenameTemplate})} />
                                </SettingsRow>
                            </SettingsCard>
                            <MediaSection value={draft} onChange={change} />
                        </>
                    )}
                </DialogBody>
                {failure && (
                    <div role="alert" className="shrink-0 border-t bg-destructive/8 px-5.5 py-3 text-destructive"><ErrorDetails key={failure} message={failure} /></div>
                )}
                <DialogFooter>
                    <Button variant="outline" disabled={starting} onClick={onClose}>{t('action.cancel')}</Button>
                    <Button disabled={!draft || starting || (!hasFixedDir && !draft.outputDir.trim())} onClick={() => void start()}>
                        {t(starting ? 'download.starting' : 'action.redownload')}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
