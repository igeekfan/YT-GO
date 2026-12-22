import {useState, type ReactNode} from 'react'
import {toast} from 'sonner'
import {useI18n} from '../i18n/context'
import {copyText} from '../lib/clipboard'
import {splitErrorMessage} from '../lib/errorMessage'
import {Button} from '@/components/ui/button'
import {cn} from '@/lib/utils'

interface Props {
    message: string
    actions?: ReactNode
    /** Shows a long reason in full instead of two lines. */
    full?: boolean
}

// Shows the reason and keeps the full text behind a button.
export default function ErrorDetails({message, actions, full}: Props) {
    const {t} = useI18n()
    const [expanded, setExpanded] = useState(false)
    const {summary, details: allDetails} = splitErrorMessage(message)
    const details = full && !allDetails.includes('\n') ? '' : allDetails

    const copy = async () => {
        try {
            await copyText(message)
            toast.success(t('action.copied'))
        } catch {
            toast.error(t('toast.copyFail'))
        }
    }

    return (
        <div className="space-y-2">
            {summary && <p className={cn('text-[13px] [overflow-wrap:anywhere]', !full && 'line-clamp-2')}>{summary}</p>}
            {(actions || details) && (
                <div className="flex flex-wrap gap-2">
                    {actions}
                    {details && (
                        <Button variant="ghost" size="sm" className="max-sm:h-10" aria-expanded={expanded} onClick={() => setExpanded(current => !current)}>
                            {t(expanded ? 'error.hideDetails' : 'error.showDetails')}
                        </Button>
                    )}
                    {expanded && (
                        <Button variant="ghost" size="sm" className="max-sm:h-10" onClick={() => void copy()}>{t('action.copy')}</Button>
                    )}
                </div>
            )}
            {expanded && details && (
                <div tabIndex={0} className="max-h-52 space-y-1.5 overflow-y-auto rounded-lg border bg-background px-3 py-2.5 text-xs leading-relaxed text-foreground [overflow-wrap:anywhere]">
                    {details.split('\n').map((line, index) => <p key={index}>{line}</p>)}
                </div>
            )}
        </div>
    )
}
