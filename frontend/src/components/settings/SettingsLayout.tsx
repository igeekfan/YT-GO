import {useId, type ReactNode} from 'react'
import {Switch} from '@/components/ui/switch'
import {cn} from '@/lib/utils'

export function SettingsCard({children, className}: {children: ReactNode; className?: string}) {
    return <section className={cn('divide-y rounded-xl border bg-card', className)}>{children}</section>
}

export function SettingsGroup({title, children}: {title: string; children: ReactNode}) {
    return (
        <div className="flex flex-col gap-3.5">
            <h2 className="-mb-1 px-0.5 text-sm font-semibold">{title}</h2>
            {children}
        </div>
    )
}

interface RowProps {
    label: string
    hint?: ReactNode
    /** Id of the control, so the label focuses it. */
    htmlFor?: string
    children: ReactNode
}

export function SettingsRow({label, hint, htmlFor, children}: RowProps) {
    return (
        <div className="grid min-h-16 items-center gap-x-6 gap-y-2.5 px-4.5 py-3.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,300px)]">
            <div className="min-w-0">
                {htmlFor
                    ? <label htmlFor={htmlFor} className="block text-sm font-medium">{label}</label>
                    : <div className="text-sm font-medium">{label}</div>}
                {hint && <div className="text-[13px] text-muted-foreground">{hint}</div>}
            </div>
            <div className="flex min-w-0 sm:justify-end">{children}</div>
        </div>
    )
}

interface SwitchRowProps {
    label: string
    hint?: string
    checked: boolean
    onChange: (checked: boolean) => void
}

export function SettingsSwitchRow({label, hint, checked, onChange}: SwitchRowProps) {
    const id = useId()
    return (
        <div className="flex min-h-16 items-center justify-between gap-6 px-4.5 py-3.5">
            <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
                <span className="block text-sm font-medium">{label}</span>
                {hint && <span className="block text-[13px] text-muted-foreground">{hint}</span>}
            </label>
            <Switch id={id} checked={checked} onCheckedChange={onChange} />
        </div>
    )
}
