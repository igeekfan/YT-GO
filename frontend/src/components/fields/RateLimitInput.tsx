import {useState} from 'react'
import {ChevronDown} from 'lucide-react'
import {useI18n} from '../../i18n/context'
import {InputGroup, InputGroupButton, InputGroupInput} from '@/components/ui/input-group'
import {DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger} from '@/components/ui/dropdown-menu'

const UNITS = [['K', 'KB/s'], ['M', 'MB/s'], ['G', 'GB/s'], ['', 'B/s']] as const
type Unit = (typeof UNITS)[number][0]

/** Splits a yt-dlp rate such as "1.5M" into its number and unit. */
function parseRate(rate: string): {amount: string; unit: Unit} | null {
    const match = /^(\d*\.?\d*)([KMG]?)$/i.exec(rate.trim())
    return match ? {amount: match[1], unit: match[2].toUpperCase() as Unit} : null
}

interface Props {
    id?: string
    value: string
    onChange: (rate: string) => void
}

export default function RateLimitInput({id, value, onChange}: Props) {
    const {t} = useI18n()
    const parsed = parseRate(value)
    const [emptyUnit, setEmptyUnit] = useState<Unit>('M')
    const unit = parsed?.amount ? parsed.unit : emptyUnit

    const update = (text: string) => {
        const next = parseRate(text)
        // Accept a pasted "500K" as well as a plain number, and drop anything yt-dlp would reject.
        if (!next) return
        if (!next.amount) {
            setEmptyUnit(unit)
            onChange('')
            return
        }
        onChange(next.amount + (next.unit || unit))
    }

    const selectUnit = (next: Unit) => {
        setEmptyUnit(next)
        if (parsed?.amount) onChange(parsed.amount + next)
    }

    return (
        <InputGroup className="sm:w-45">
            <InputGroupInput id={id} inputMode="decimal" value={parsed ? parsed.amount : value}
                onChange={event => update(event.target.value)} placeholder={t('settings.rateLimitUnlimited')} />
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <InputGroupButton className="pr-1" aria-label={`${t('settings.rateLimitUnit')}: ${UNITS.find(([key]) => key === unit)?.[1]}`}>
                        {UNITS.find(([key]) => key === unit)?.[1]}<ChevronDown aria-hidden="true" className="text-muted-foreground" />
                    </InputGroupButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                    {UNITS.map(([key, label]) => (
                        <DropdownMenuCheckboxItem key={label} checked={key === unit} onCheckedChange={() => selectUnit(key)}>{label}</DropdownMenuCheckboxItem>
                    ))}
                </DropdownMenuContent>
            </DropdownMenu>
        </InputGroup>
    )
}
