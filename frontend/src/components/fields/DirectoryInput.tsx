import {lazy, Suspense, useState} from 'react'
import {Folder} from 'lucide-react'
import {toast} from 'sonner'
import {backendMode, SelectFolder} from '../../lib/backend'
import {useI18n} from '../../i18n/context'
import {InputGroup, InputGroupButton, InputGroupInput} from '@/components/ui/input-group'

const DirBrowser = lazy(() => import('../DirBrowser'))

interface Props {
    id?: string
    value: string
    onChange: (directory: string) => void
    placeholder?: string
    /** Folder the picker opens at when the field is empty. */
    fallbackPath?: string
}

export default function DirectoryInput({id, value, onChange, placeholder, fallbackPath = ''}: Props) {
    const {t} = useI18n()
    const [browserLoaded, setBrowserLoaded] = useState(false)
    const [browserOpen, setBrowserOpen] = useState(false)

    const browse = async () => {
        if (backendMode !== 'desktop') {
            setBrowserLoaded(true)
            setBrowserOpen(true)
            return
        }
        try {
            const directory = await SelectFolder(value || fallbackPath)
            if (directory) onChange(directory)
        } catch (error) {
            toast.error(error instanceof Error ? error.message : String(error))
        }
    }

    return (
        <>
            <InputGroup>
                <Folder aria-hidden="true" />
                <InputGroupInput id={id} value={value} title={value} spellCheck={false}
                    onChange={event => onChange(event.target.value)}
                    placeholder={placeholder ?? t(backendMode === 'web' ? 'outputDir.serverPathPlaceholder' : 'outputDir.placeholder')} />
                <InputGroupButton onClick={() => void browse()}>{t('outputDir.browse')}</InputGroupButton>
            </InputGroup>
            {browserLoaded && (
                <Suspense fallback={null}>
                    <DirBrowser open={browserOpen} initialPath={value || fallbackPath} onSelect={onChange}
                        onClose={() => setBrowserOpen(false)} />
                </Suspense>
            )}
        </>
    )
}
