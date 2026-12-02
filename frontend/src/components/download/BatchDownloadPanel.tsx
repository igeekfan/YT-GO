import {type ChangeEvent, type FormEvent, type ReactNode, useId, useRef, useState} from 'react'
import {ListPlus} from 'lucide-react'
import {toast} from 'sonner'
import {useI18n} from '../../i18n/context'
import {ReviewDownloadURLs, StartDownload} from '../../lib/backend'
import type {DownloadOptions, DownloadURLReview} from '../../types'
import {Badge, type BadgeProps} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Checkbox} from '@/components/ui/checkbox'
import {Label} from '@/components/ui/label'

interface Props {
    outputDir: string
    hasFixedDir: boolean
    quality: string
    options: DownloadOptions
    directoryField: ReactNode
}

interface BatchEntry extends DownloadURLReview {
    selected: boolean
}

const STATUS_VARIANTS: Record<string, BadgeProps['variant']> = {
    valid: 'outline',
    invalid: 'destructive',
    duplicate: 'outline',
    queued: 'secondary',
    error: 'destructive',
}

const MAX_LINK_FILE_KIB = 128

function isSelectable(entry: BatchEntry) {
    return entry.status === 'valid' || entry.status === 'error'
}

export default function BatchDownloadPanel({outputDir, hasFixedDir, quality, options, directoryField}: Props) {
    const {t} = useI18n()
    const inputId = useId()
    const fileInput = useRef<HTMLInputElement>(null)
    const [draft, setDraft] = useState('')
    const [reviewedInput, setReviewedInput] = useState('')
    const [entries, setEntries] = useState<BatchEntry[]>([])
    const [activity, setActivity] = useState<'importing' | 'reviewing' | 'queueing' | null>(null)
    const [importError, setImportError] = useState('')
    const [reviewError, setReviewError] = useState('')
    const queuedKeys = useRef(new Set<string>())
    const needsReview = draft !== reviewedInput
    const readyCount = entries.filter(entry => entry.status === 'valid').length
    const queuedCount = entries.filter(entry => entry.status === 'queued').length
    const selectableCount = entries.filter(isSelectable).length
    const selected = entries.filter(entry => entry.selected)
    const allSelected = selected.length === selectableCount

    const importLinks = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if (!file || activity) return

        setImportError('')
        setReviewError('')
        if (!file.name.toLowerCase().endsWith('.txt')) {
            setImportError('batch.importType')
            return
        }
        if (file.size > MAX_LINK_FILE_KIB * 1024) {
            setImportError('batch.importSize')
            return
        }

        setActivity('importing')
        try {
            const text = new TextDecoder('utf-8', {fatal: true}).decode(await file.arrayBuffer()).replace(/\r\n?/g, '\n')
            if (!text.trim()) {
                setImportError('batch.importEmpty')
                return
            }
            if (text.includes('\0')) {
                setImportError('batch.importReadFailed')
                return
            }
            setDraft(current => current && !current.endsWith('\n') ? `${current}\n${text}` : current + text)
        } catch {
            setImportError('batch.importReadFailed')
        } finally {
            setActivity(null)
        }
    }

    const reviewLinks = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        if (!draft.trim() || !needsReview || activity) return
        setImportError('')
        setReviewError('')
        setActivity('reviewing')
        try {
            const results = await ReviewDownloadURLs(draft)
            setEntries(results.map(entry => {
                if (entry.status === 'valid' && queuedKeys.current.has(entry.key)) {
                    return {...entry, status: 'queued', selected: false}
                }
                return {...entry, selected: entry.status === 'valid'}
            }))
            setReviewedInput(draft)
        } catch (error) {
            setReviewError(error instanceof Error ? error.message : String(error))
        } finally {
            setActivity(null)
        }
    }

    const queueSelected = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault()
        if (needsReview || activity || selected.length === 0) return
        if (!hasFixedDir && !outputDir.trim()) {
            toast.error(t('download.noDir'))
            return
        }

        setActivity('queueing')
        try {
            for (const entry of selected) {
                let result: BatchEntry
                try {
                    await StartDownload({url: entry.url, outputDir, quality, options})
                    queuedKeys.current.add(entry.key)
                    result = {...entry, status: 'queued', selected: false, error: ''}
                } catch (error) {
                    result = {...entry, status: 'error', error: error instanceof Error ? error.message : String(error)}
                }
                setEntries(current => current.map(row => row.line === entry.line ? result : row))
            }
        } finally {
            setActivity(null)
        }
    }

    const clearLinks = () => {
        setDraft('')
        setReviewedInput('')
        setEntries([])
        setImportError('')
        setReviewError('')
        queuedKeys.current.clear()
    }

    return (
        <section className="space-y-3 rounded-xl border bg-card/70 p-4 shadow-xs">
            <form className="space-y-2.5" method="post" onSubmit={reviewLinks} aria-labelledby={`${inputId}-label`}>
                <Label id={`${inputId}-label`} htmlFor={inputId}>{t('batch.links')}</Label>
                <p id={`${inputId}-hint`} className="text-xs text-muted-foreground">{t('batch.hint')}</p>
                <textarea
                    id={inputId}
                    name="links"
                    rows={4}
                    required
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    aria-describedby={`${inputId}-hint`}
                    value={draft}
                    readOnly={activity !== null}
                    onChange={event => {
                        setDraft(event.target.value)
                        setImportError('')
                        setReviewError('')
                    }}
                    className="block w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-base focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-primary/30 sm:text-sm"
                />
                <input ref={fileInput} type="file" accept=".txt" hidden onChange={importLinks} />
                <div className="flex flex-wrap justify-end gap-2">
                    <Button type="button" variant="outline" size="sm" disabled={!!activity} onClick={() => fileInput.current?.click()}>
                        {activity === 'importing' ? t('batch.importing') : t('batch.import')}
                    </Button>
                    <Button type="button" variant="ghost" size="sm" disabled={!!activity || (!draft && entries.length === 0)} onClick={clearLinks}>
                        {t('action.clear')}
                    </Button>
                    <Button type="submit" variant="outline" size="sm" disabled={!!activity || !draft.trim() || !needsReview}>
                        {activity === 'reviewing' ? t('batch.reviewing') : t('batch.review')}
                    </Button>
                </div>
            </form>

            <div role="status">
                {importError && <p className="text-sm text-destructive">{t(importError, {limit: MAX_LINK_FILE_KIB})}</p>}
                {reviewError && <p className="text-sm text-destructive">{t('batch.reviewFailed')} · {reviewError}</p>}
                {entries.length > 0 && !needsReview && (
                    <p id={`${inputId}-summary`} className="text-xs text-muted-foreground">
                        {t('batch.summary', {ready: readyCount, queued: queuedCount, attention: entries.length - readyCount - queuedCount})}
                    </p>
                )}
            </div>

            {entries.length > 0 && !needsReview && (
                <form className="space-y-3" method="post" onSubmit={queueSelected} aria-label={t('batch.reviewedLinks')} aria-describedby={`${inputId}-summary`}>
                    {selectableCount > 1 && (
                        <div className="flex items-center gap-2.5 px-3">
                            <Checkbox
                                id={`${inputId}-select-all`}
                                checked={allSelected || (selected.length > 0 ? 'indeterminate' : false)}
                                disabled={!!activity}
                                onCheckedChange={checked => setEntries(current => current.map(entry =>
                                    isSelectable(entry) ? {...entry, selected: checked === true} : entry
                                ))}
                            />
                            <Label htmlFor={`${inputId}-select-all`} className="cursor-pointer py-1">{t('batch.selectAll')}</Label>
                        </div>
                    )}
                    <ul className="max-h-64 divide-y overflow-y-auto rounded-lg border">
                        {entries.map(entry => {
                            const rowId = `${inputId}-${entry.line}`
                            const adjustable = isSelectable(entry)
                            return (
                                <li key={entry.line} className="flex min-h-11 flex-wrap items-center gap-x-2.5 gap-y-1 px-3 py-2">
                                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                                        {adjustable && (
                                            <Checkbox
                                                id={rowId}
                                                name="selectedLinks"
                                                value={entry.url}
                                                checked={entry.selected}
                                                disabled={!!activity}
                                                onCheckedChange={checked => setEntries(current => current.map(row =>
                                                    row.line === entry.line ? {...row, selected: checked === true} : row
                                                ))}
                                            />
                                        )}
                                        <div className="min-w-0 break-all text-sm">
                                            {adjustable
                                                ? <Label htmlFor={rowId} className="cursor-pointer py-1 leading-snug">{entry.url}</Label>
                                                : entry.url}
                                            <span className="block text-xs text-muted-foreground">{t('batch.line', {line: entry.line})}</span>
                                        </div>
                                    </div>
                                    <Badge variant={STATUS_VARIANTS[entry.status]}>{t(`batch.status.${entry.status}`)}</Badge>
                                    {entry.error && <p className="basis-full break-words text-xs text-destructive">{entry.error}</p>}
                                </li>
                            )
                        })}
                    </ul>

                    {selectableCount > 0 && (
                        <>
                            {directoryField}
                            <div className="flex justify-end">
                                <Button type="submit" disabled={!!activity || selected.length === 0}>
                                    <ListPlus aria-hidden="true" className="h-4 w-4" />
                                    {activity === 'queueing' ? t('batch.queueing') : t('batch.queueSelected', {count: selected.length})}
                                </Button>
                            </div>
                        </>
                    )}
                </form>
            )}
        </section>
    )
}
