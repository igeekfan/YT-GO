import {useId} from 'react'
import {useI18n} from '../../i18n/context'
import {DATE_FILENAME_TEMPLATE, DEFAULT_FILENAME_TEMPLATE} from '../../lib/downloadProfiles'
import FilenameTemplateInput from '../fields/FilenameTemplateInput'
import {SettingsCard} from './SettingsLayout'

const PRESETS = [
    ['title', DEFAULT_FILENAME_TEMPLATE],
    ['uploaderTitle', '%(uploader)s - %(title)s.%(ext)s'],
    ['dateTitle', DATE_FILENAME_TEMPLATE],
    ['titleId', '%(title)s [%(id)s].%(ext)s'],
] as const

interface Props {
    value: string
    extension: string
    onChange: (template: string) => void
}

export default function FilenameCard({value, extension, onChange}: Props) {
    const {t} = useI18n()
    const id = useId()
    const template = value || DEFAULT_FILENAME_TEMPLATE
    const sample: Record<string, string> = {
        title: t('filename.sample.title'), uploader: t('filename.sample.uploader'), upload_date: '20260115',
        id: 'dQw4w9WgXcQ', playlist_index: '1', ext: extension,
    }
    const preview = template.replace(/%\((\w+)\)s/g, (token, name: string) => sample[name] ?? token)

    return (
        <SettingsCard className="space-y-2.5 divide-y-0 px-4.5 py-4">
            <label htmlFor={id} className="block text-sm font-medium">{t('settings.filenameTemplate')}</label>
            <div className="flex flex-wrap gap-1.5">
                {PRESETS.map(([name, preset]) => (
                    <button key={name} type="button" aria-pressed={template === preset} onClick={() => onChange(preset)}
                        className="h-8 rounded-lg border border-input px-3 text-[13px] font-medium transition-colors hover:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-foreground max-sm:h-10">
                        {t(`settings.filenamePreset.${name}`)}
                    </button>
                ))}
            </div>
            <FilenameTemplateInput id={id} value={value} onChange={onChange} />
            <div className="rounded-lg bg-muted px-3 py-2.5">
                <div className="text-[13px] text-muted-foreground">{t('filename.preview')}</div>
                <div className="break-words text-sm font-medium">{preview}</div>
            </div>
        </SettingsCard>
    )
}
