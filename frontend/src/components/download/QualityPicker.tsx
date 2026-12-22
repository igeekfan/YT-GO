import {useId} from 'react'
import {X} from 'lucide-react'
import type {MediaDownloadController} from '../../hooks/useMediaDownload'
import {useI18n} from '../../i18n/context'
import {DOWNLOAD_QUALITIES} from '../../lib/downloadProfiles'
import {InputGroupButton} from '@/components/ui/input-group'
import {SegmentedControl} from '@/components/ui/segmented-control'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'

// Radix does not allow an empty value for an option.
const NO_PLAN = ':none'

/** Quality and plan for the video, or for all ticked rows of a list. */
export default function QualityPicker({media}: {media: MediaDownloadController}) {
    const {t} = useI18n()
    const id = useId()
    const {isList, pickedItems, plans, activePlan, customFormatLabel} = media
    const disabled = media.isStarting || (isList && pickedItems.length === 0)

    return (
        <div>
            {isList && <p className="mb-2 text-sm font-semibold">{t('batch.applyTo', {count: pickedItems.length})}</p>}
            <div className="mb-2.5 flex flex-wrap items-center gap-2">
                <span className="shrink-0 whitespace-nowrap text-sm font-medium">{t('settings.quality.short')}</span>
                {plans.length > 0 && (
                    <div className="flex min-w-0 flex-[1_1_15rem] items-center justify-end gap-2">
                        <label htmlFor={id} className="min-w-0 text-right text-[13px] text-muted-foreground">{t('profile.apply')}</label>
                        <div className="w-42 min-w-28">
                            <Select value={media.hasMixedPlans ? '' : activePlan?.id ?? NO_PLAN} disabled={disabled}
                                onValueChange={value => media.choosePlan(value === NO_PLAN ? '' : value)}>
                                <SelectTrigger id={id}><SelectValue placeholder={t('batch.mixed')} /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value={NO_PLAN}>{t('profile.none')}</SelectItem>
                                    {plans.map(plan => <SelectItem key={plan.id} value={plan.id}>{plan.name}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                )}
            </div>
            {customFormatLabel && !isList ? (
                <div className="inline-flex max-w-full items-center gap-1 rounded-lg bg-muted py-[3px] pl-3 pr-[3px] text-sm">
                    <span className="min-w-0 truncate" title={customFormatLabel}>{customFormatLabel}</span>
                    <InputGroupButton iconOnly onClick={() => media.selectFormatMode('single')} aria-label={t('format.usePreset')}>
                        <X aria-hidden="true" />
                    </InputGroupButton>
                </div>
            ) : (
                <SegmentedControl label={t('settings.quality.short')} value={media.task.quality} disabled={disabled} onChange={media.setQuality}
                    options={DOWNLOAD_QUALITIES.map(quality => ({
                        value: quality as string,
                        label: t(quality === 'audio' ? 'format.mode.audioOnly' : `quality.${quality}`),
                    }))} />
            )}
        </div>
    )
}
