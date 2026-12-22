import {useI18n} from '../../i18n/context'
import {DOWNLOAD_QUALITIES} from '../../lib/downloadProfiles'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'

interface Props {
    id: string
    value: string
    /** A format that was picked by hand, offered next to the presets. */
    customValue?: string
    onChange: (quality: string) => void
}

export default function QualitySelect({id, value, customValue, onChange}: Props) {
    const {t} = useI18n()
    return (
        <Select value={value} onValueChange={onChange}>
            <SelectTrigger id={id} className="sm:w-45"><SelectValue /></SelectTrigger>
            <SelectContent>
                {customValue && !DOWNLOAD_QUALITIES.some(quality => quality === customValue) && (
                    <SelectItem value={customValue}>{t('quality.custom')}</SelectItem>
                )}
                {DOWNLOAD_QUALITIES.map(quality => (
                    <SelectItem key={quality} value={quality} description={quality === 'best' ? t('quality.bestHint') : undefined}>
                        {t(quality === 'audio' ? 'format.mode.audioOnly' : `quality.${quality}`)}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    )
}
