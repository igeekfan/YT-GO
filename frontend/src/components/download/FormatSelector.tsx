import {useId} from 'react'
import {ChevronDown} from 'lucide-react'
import type {MediaDownloadController} from '../../hooks/useMediaDownload'
import {useI18n} from '../../i18n/context'
import {sortFormats, type FormatMode} from '../../lib/downloadComposer'
import type {FormatInfo} from '../../types'
import {Button} from '@/components/ui/button'
import {Collapsible, CollapsibleContent, CollapsibleTrigger} from '@/components/ui/collapsible'
import {SegmentedControl} from '@/components/ui/segmented-control'

const MODES = [
    ['single', 'format.mode.single'],
    ['combine', 'format.mode.combine'],
    ['audio-only', 'format.mode.audioOnly'],
    ['video-only', 'format.mode.videoOnly'],
] as const

interface FormatListProps {
    label: string
    emptyLabel: string
    formats: FormatInfo['formats']
    value: string
    getLabel: (format: FormatInfo['formats'][number]) => string
    onChange: (formatId: string) => void
}

function FormatList({label, emptyLabel, formats, value, getLabel, onChange}: FormatListProps) {
    const name = useId()
    const options = [{id: '', label: emptyLabel}, ...formats.map(format => ({id: format.formatId, label: getLabel(format)}))]
    return (
        <fieldset className="min-w-0 space-y-1.5">
            <legend className="float-left mb-1.5 text-[13px] text-muted-foreground">{label}</legend>
            <div className="clear-both max-h-56 overflow-y-auto rounded-xl border p-1">
                {options.map(option => (
                    <label key={option.id} className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-[13px] hover:bg-accent has-checked:bg-accent has-checked:font-medium has-focus-visible:ring-2 has-focus-visible:ring-inset has-focus-visible:ring-ring max-sm:min-h-11">
                        <input type="radio" name={name} checked={value === option.id} onChange={() => onChange(option.id)}
                            className="size-4 shrink-0 appearance-none rounded-full border border-input bg-card outline-hidden checked:border-[5px] checked:border-primary" />
                        <span className="min-w-0 break-words">{option.label}</span>
                    </label>
                ))}
            </div>
        </fieldset>
    )
}

export default function FormatSelector({media}: {media: MediaDownloadController}) {
    const {t} = useI18n()
    const {
        formatInfo, formatMode, isGettingFormats, formatExpanded, setFormatExpanded, hasSeparateTrackFormats,
        selectedFormat, setSelectedFormat,
        selectedVideoFormat, setSelectedVideoFormat,
        selectedAudioFormat, setSelectedAudioFormat,
        combineVideoFormats, combineAudioFormats,
        getFormatOptionLabel, selectFormatMode, selectBestQuality, getFormats,
    } = media

    return (
        <Collapsible open={formatExpanded} onOpenChange={setFormatExpanded} className="px-4.5 py-3.5">
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5">
                <div className="min-w-0 flex-[1_1_14rem]">
                    <div className="text-sm font-medium">{t('format.manual')}</div>
                    <div className="text-[13px] text-muted-foreground">{t('format.manualHint')}</div>
                </div>
                {formatInfo ? (
                    <CollapsibleTrigger asChild>
                        <Button variant="outline" className="group">
                            {t('format.choose')}
                            <ChevronDown aria-hidden="true" className="size-4 text-muted-foreground transition-transform group-data-[state=open]:rotate-180" />
                        </Button>
                    </CollapsibleTrigger>
                ) : (
                    <Button variant="outline" onClick={() => void getFormats()} disabled={isGettingFormats}>
                        {t(isGettingFormats ? 'format.loading' : 'format.detect')}
                    </Button>
                )}
            </div>
            {formatInfo && (
                <CollapsibleContent className="space-y-3 pt-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                        <SegmentedControl<FormatMode> label={t('format.label')} value={formatMode} onChange={selectFormatMode}
                            options={MODES.map(([value, label]) => ({value, label: t(label)}))} />
                        <Button variant="ghost" onClick={selectBestQuality}>{t('format.bestQuality')}</Button>
                    </div>
                    {formatMode === 'single' && (
                        <FormatList label={t('format.label')} emptyLabel={t('format.usePreset')} getLabel={getFormatOptionLabel}
                            formats={sortFormats(formatInfo.formats.filter(format => format.hasVideo || format.hasAudio))}
                            value={selectedFormat} onChange={setSelectedFormat} />
                    )}
                    {formatMode === 'combine' && !hasSeparateTrackFormats && (
                        <p className="rounded-lg bg-muted px-3.5 py-3 text-[13px]">{t('format.combineUnavailable')}</p>
                    )}
                    {(formatMode !== 'single' && (formatMode !== 'combine' || hasSeparateTrackFormats)) && (
                        <div className={formatMode === 'combine' ? 'grid gap-3 sm:grid-cols-2' : ''}>
                            {formatMode !== 'audio-only' && (
                                <FormatList label={t('format.video')} emptyLabel={t('format.auto')} getLabel={getFormatOptionLabel}
                                    formats={combineVideoFormats} value={selectedVideoFormat} onChange={setSelectedVideoFormat} />
                            )}
                            {formatMode !== 'video-only' && (
                                <FormatList label={t('format.audio')} emptyLabel={t('format.auto')} getLabel={getFormatOptionLabel}
                                    formats={combineAudioFormats} value={selectedAudioFormat} onChange={setSelectedAudioFormat} />
                            )}
                        </div>
                    )}
                </CollapsibleContent>
            )}
        </Collapsible>
    )
}
