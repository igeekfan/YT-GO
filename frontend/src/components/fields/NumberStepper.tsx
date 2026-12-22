import {Minus, Plus} from 'lucide-react'
import {useI18n} from '../../i18n/context'
import {InputGroup, InputGroupButton} from '@/components/ui/input-group'

interface Props {
    label: string
    value: number
    min: number
    max: number
    onChange: (value: number) => void
}

export default function NumberStepper({label, value, min, max, onChange}: Props) {
    const {t} = useI18n()
    return (
        <InputGroup role="group" aria-label={label} className="w-auto gap-0.5 px-[3px]">
            <InputGroupButton iconOnly aria-label={t('action.decrease')} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}>
                <Minus aria-hidden="true" />
            </InputGroupButton>
            <output className="w-10 text-center font-medium tabular-nums">{value}</output>
            <InputGroupButton iconOnly aria-label={t('action.increase')} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}>
                <Plus aria-hidden="true" />
            </InputGroupButton>
        </InputGroup>
    )
}
