import {useRef} from 'react'
import {ChevronDown} from 'lucide-react'
import {useI18n} from '../../i18n/context'
import {DEFAULT_FILENAME_TEMPLATE} from '../../lib/downloadProfiles'
import {InputGroup, InputGroupButton, InputGroupInput} from '@/components/ui/input-group'
import {DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger} from '@/components/ui/dropdown-menu'

const VARIABLES = ['title', 'uploader', 'upload_date', 'id', 'playlist_index', 'ext'] as const

interface Props {
    id?: string
    value: string
    onChange: (template: string) => void
}

export default function FilenameTemplateInput({id, value, onChange}: Props) {
    const {t} = useI18n()
    const input = useRef<HTMLInputElement>(null)
    const caret = useRef<number | null>(null)

    const insert = (variable: string) => {
        const template = value || DEFAULT_FILENAME_TEMPLATE
        const extension = template.lastIndexOf('.%(ext)s')
        const end = extension >= 0 ? extension : template.length
        const position = value && caret.current !== null ? Math.min(caret.current, template.length) : end
        const token = `%(${variable})s`
        onChange(template.slice(0, position) + token + template.slice(position))
        caret.current = position + token.length
    }

    return (
        <InputGroup>
            <InputGroupInput ref={input} id={id} className="font-mono text-[13px]" value={value} maxLength={512} spellCheck={false}
                placeholder={DEFAULT_FILENAME_TEMPLATE}
                onSelect={event => { caret.current = event.currentTarget.selectionStart }}
                onChange={event => onChange(event.target.value)} />
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <InputGroupButton className="pr-1">{t('filename.insert')}<ChevronDown aria-hidden="true" className="text-muted-foreground" /></InputGroupButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-60" onCloseAutoFocus={event => {
                    event.preventDefault()
                    input.current?.focus()
                    if (caret.current !== null) input.current?.setSelectionRange(caret.current, caret.current)
                }}>
                    {VARIABLES.map(variable => (
                        <DropdownMenuItem key={variable} onSelect={() => insert(variable)}>
                            <span>
                                <span className="block">{t(`filename.variable.${variable}`)}</span>
                                <span className="block font-mono text-xs text-muted-foreground">%({variable})s</span>
                            </span>
                        </DropdownMenuItem>
                    ))}
                </DropdownMenuContent>
            </DropdownMenu>
        </InputGroup>
    )
}
