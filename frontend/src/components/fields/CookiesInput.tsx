import {useRef, useState, type ChangeEvent} from 'react'
import {FileText, X} from 'lucide-react'
import {backendMode, SelectCookiesFile, UploadCookiesFile} from '../../lib/backend'
import {toastError} from '../../lib/errorMessage'
import {useI18n} from '../../i18n/context'
import {InputGroup, InputGroupButton, InputGroupInput} from '@/components/ui/input-group'

interface Props {
    id?: string
    value: string
    onChange: (path: string) => void
}

export default function CookiesInput({id, value, onChange}: Props) {
    const {t} = useI18n()
    const fileInput = useRef<HTMLInputElement>(null)
    const [uploading, setUploading] = useState(false)

    const reportError = (error: unknown) => {
        toastError(t('settings.cookiesFileFailed'), error)
    }

    const selectFile = async () => {
        if (backendMode !== 'desktop') {
            fileInput.current?.click()
            return
        }
        try {
            const path = await SelectCookiesFile()
            if (path) onChange(path)
        } catch (error) {
            reportError(error)
        }
    }

    const upload = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if (!file) return
        setUploading(true)
        try {
            onChange((await UploadCookiesFile(file)).path)
        } catch (error) {
            reportError(error)
        } finally {
            setUploading(false)
        }
    }

    return (
        <InputGroup>
            <FileText aria-hidden="true" />
            <InputGroupInput id={id} value={value} title={value} spellCheck={false}
                onChange={event => onChange(event.target.value)} placeholder={t('settings.cookiesFilePlaceholder')} />
            {value && (
                <InputGroupButton iconOnly aria-label={t('settings.cookiesFileRemove')} onClick={() => onChange('')}>
                    <X aria-hidden="true" />
                </InputGroupButton>
            )}
            <InputGroupButton disabled={uploading} onClick={() => void selectFile()}>
                {t(backendMode === 'desktop' ? 'outputDir.browse' : 'action.upload')}
            </InputGroupButton>
            <input ref={fileInput} type="file" accept=".txt,.cookies" hidden onChange={event => void upload(event)} />
        </InputGroup>
    )
}
