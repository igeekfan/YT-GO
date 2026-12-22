import {useState} from 'react'
import {ChevronDown, X} from 'lucide-react'
import {useI18n} from '../../i18n/context'
import {InputGroup, InputGroupButton, InputGroupInput} from '@/components/ui/input-group'
import {DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuTrigger} from '@/components/ui/dropdown-menu'

const COMMON_LANGUAGES = [
    ['zh-Hans', '简体中文'], ['zh-Hant', '繁體中文'], ['en', 'English'], ['ja', '日本語'],
    ['ko', '한국어'], ['fr', 'Français'], ['de', 'Deutsch'], ['es', 'Español'],
] as const

function parseLanguages(value: string): string[] {
    return [...new Set(value.split(/[,，]/).map(code => code.trim()).filter(Boolean))]
}

interface Props {
    id?: string
    /** Comma-separated yt-dlp language codes. Empty means every language. */
    value: string
    onChange: (languages: string) => void
}

export default function SubtitleLanguagesInput({id, value, onChange}: Props) {
    const {t} = useI18n()
    const [draft, setDraft] = useState('')
    const languages = parseLanguages(value)

    const save = (next: string[]) => onChange(next.join(','))
    const addDraft = () => {
        const added = parseLanguages(draft)
        setDraft('')
        if (added.length > 0) save([...new Set([...languages, ...added])])
    }

    return (
        <InputGroup className="gap-1 pl-1">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1 py-[3px]">
                {languages.map(code => (
                    <span key={code} className="inline-flex h-7 max-w-full items-center rounded-md bg-secondary pl-2.5 text-[13px] font-medium" title={code}>
                        <span className="truncate">{COMMON_LANGUAGES.find(([key]) => key === code)?.[1] ?? code}</span>
                        <InputGroupButton iconOnly className="h-6 w-6 max-sm:h-7 max-sm:w-7 [&>svg]:size-3.5" aria-label={t('subtitleLangs.remove', {code})}
                            onClick={() => save(languages.filter(language => language !== code))}>
                            <X aria-hidden="true" />
                        </InputGroupButton>
                    </span>
                ))}
                <InputGroupInput id={id} className="h-7 min-w-16 pl-2" value={draft} spellCheck={false} autoCapitalize="none"
                    placeholder={t(languages.length > 0 ? 'subtitleLangs.add' : 'subtitleLangs.all')}
                    onChange={event => setDraft(event.target.value)}
                    onBlur={addDraft}
                    onKeyDown={event => {
                        if (event.nativeEvent.isComposing) return
                        if (event.key === 'Enter' || event.key === ',') {
                            event.preventDefault()
                            addDraft()
                        } else if (event.key === 'Backspace' && !draft && languages.length > 0) {
                            save(languages.slice(0, -1))
                        }
                    }} />
            </div>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <InputGroupButton iconOnly aria-label={t('subtitleLangs.common')}><ChevronDown aria-hidden="true" /></InputGroupButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                    {COMMON_LANGUAGES.map(([code, label]) => (
                        <DropdownMenuCheckboxItem key={code} checked={languages.includes(code)}
                            onSelect={event => event.preventDefault()}
                            onCheckedChange={checked => save(checked ? [...languages, code] : languages.filter(language => language !== code))}>
                            {label}
                        </DropdownMenuCheckboxItem>
                    ))}
                </DropdownMenuContent>
            </DropdownMenu>
        </InputGroup>
    )
}
