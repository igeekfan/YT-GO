import {useI18n} from '../../i18n/context'
import {AUDIO_FORMATS, VIDEO_CONTAINERS} from '../../lib/downloadProfiles'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'

interface OutputFormatProps {
    id: string
    audio: boolean
    value?: string
    allowAppDefault?: boolean
    className?: string
    onChange: (format: string | undefined) => void
}

export function OutputFormatSelect({id, audio, value, allowAppDefault, className, onChange}: OutputFormatProps) {
    const {t} = useI18n()
    const autoValue = audio ? 'default' : 'auto'
    const formats = audio ? AUDIO_FORMATS : VIDEO_CONTAINERS
    return (
        <Select name={audio ? 'audioFormat' : 'videoContainer'}
            value={value || (allowAppDefault ? 'inherit' : autoValue)}
            onValueChange={next => onChange(next === 'inherit' ? undefined : next)}>
            <SelectTrigger id={id} className={className}><SelectValue /></SelectTrigger>
            <SelectContent>
                {allowAppDefault && <SelectItem value="inherit">{t('settings.useDefault')}</SelectItem>}
                <SelectItem value={autoValue}>{t(audio ? 'settings.audioFormatDefault' : 'settings.mergeOutputFormatAuto')}</SelectItem>
                {formats.map(([format, label]) => <SelectItem key={format} value={format}>{label}</SelectItem>)}
            </SelectContent>
        </Select>
    )
}
