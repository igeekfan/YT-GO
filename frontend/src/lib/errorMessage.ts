import {toast, type ExternalToast} from 'sonner'

export function getErrorMessage(error: unknown): string {
    if (typeof error === 'string') return error
    return (error as {message?: string} | null)?.message || (error instanceof Error ? '' : String(error ?? ''))
}

// The backend puts the reason on the first line and the advice and raw yt-dlp output below it.
export function splitErrorMessage(message: string): {summary: string; details: string} {
    const lines = message.split('\n').map(line => line.trim()).filter(Boolean)
    const isRawWarning = /^warning:/i.test(lines[0] ?? '')
    const reason = (isRawWarning && lines.find(line => /^error:/i.test(line))) || lines[0] || ''
    const summary = reason.replace(/^error:\s*(\[[^\]]+\]\s*)?/i, '')
    const hasDetails = lines.length > 1 || summary.length > 120
    return {summary, details: hasDetails ? lines.join('\n') : ''}
}

/** Whether the save folder refused the file. Browsers can also refuse access to their cookies. */
export function isFolderDenied(message: string): boolean {
    return /\[Errno 13\]|\[WinError 5\]|permission denied|access is denied/i.test(message) && !/cookie/i.test(message)
}

export function toastError(title: string, error: unknown, options?: ExternalToast) {
    const {summary} = splitErrorMessage(getErrorMessage(error))
    toast.error(title, {description: summary || undefined, ...options})
}
