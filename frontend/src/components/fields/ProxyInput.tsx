import {useId, useState} from 'react'
import {Globe, X} from 'lucide-react'
import {useI18n} from '../../i18n/context'
import {InputGroup, InputGroupButton, InputGroupInput} from '@/components/ui/input-group'

// Mirrors validateProxyValue in internal/core/settings_registry.go.
export function isValidProxy(value: string, allowDirect = false): boolean {
    const proxy = value.trim()
    if (!proxy || (allowDirect && proxy.toLowerCase() === 'direct')) return true
    return /^(https?|socks5h?):\/\/[^\s/]+/i.test(proxy)
}

interface Props {
    id?: string
    value: string
    onChange: (proxy: string) => void
    placeholder: string
    allowDirect?: boolean
}

export default function ProxyInput({id, value, onChange, placeholder, allowDirect}: Props) {
    const {t} = useI18n()
    const errorId = useId()
    // Wait until the field loses focus, so a half-typed address is not flagged.
    const [touched, setTouched] = useState(false)
    const invalid = touched && !isValidProxy(value, allowDirect)

    return (
        <div className="w-full min-w-0">
            <InputGroup invalid={invalid}>
                <Globe aria-hidden="true" />
                <InputGroupInput id={id} value={value} spellCheck={false} autoCapitalize="none" placeholder={placeholder}
                    aria-invalid={invalid} aria-describedby={invalid ? errorId : undefined}
                    onBlur={() => setTouched(true)} onChange={event => onChange(event.target.value)} />
                {value && (
                    <InputGroupButton iconOnly aria-label={t('action.clear')} onClick={() => onChange('')}>
                        <X aria-hidden="true" />
                    </InputGroupButton>
                )}
            </InputGroup>
            {invalid && <p id={errorId} className="mt-1.5 text-[13px] text-destructive">{t('settings.proxyInvalid')}</p>}
        </div>
    )
}
