import {Fragment, useCallback, useEffect, useState} from 'react'
import {ChevronRight, Folder} from 'lucide-react'
import {BrowseDir, type BrowseDirResult} from '../lib/backend'
import {useI18n} from '../i18n/context'
import {Button} from '@/components/ui/button'
import {Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'

interface Props {
    open: boolean
    initialPath: string
    onSelect: (path: string) => void
    onClose: () => void
}

function getBreadcrumbs({path, homeDir}: BrowseDirResult) {
    if (!path.startsWith(homeDir)) return []
    return Array.from(path.slice(homeDir.length).matchAll(/[^\\/]+/g), match => ({
        name: match[0],
        path: path.slice(0, homeDir.length + match.index + match[0].length),
    }))
}

function DirBrowser({open, initialPath, onSelect, onClose}: Props) {
    const {t} = useI18n()
    const [directory, setDirectory] = useState<BrowseDirResult | null>(null)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')

    const load = useCallback(async (path: string, fallback?: string) => {
        setLoading(true)
        setError('')
        try {
            setDirectory(await BrowseDir(path).catch(error => {
                if (fallback === undefined) throw error
                return BrowseDir(fallback)
            }))
        } catch (error) {
            setError(error instanceof Error ? error.message : String(error))
        } finally {
            setLoading(false)
        }
    }, [])

    useEffect(() => {
        // A saved path may no longer exist; start at the download root instead.
        if (open) void load(initialPath, '')
        // Only the path at opening time matters.
    }, [open, load]) // eslint-disable-line react-hooks/exhaustive-deps

    const openChild = (name: string) => {
        if (!directory) return
        const separator = directory.path.includes('\\') ? '\\' : '/'
        void load(directory.path.endsWith(separator) ? directory.path + name : directory.path + separator + name)
    }

    const breadcrumbs = directory ? getBreadcrumbs(directory) : []

    return (
        <Dialog open={open} onOpenChange={next => { if (!next) onClose() }}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>{t('dirBrowser.title')}</DialogTitle>
                    <DialogDescription>{t('dirBrowser.description')}</DialogDescription>
                </DialogHeader>
                <DialogBody>
                    <nav aria-label={t('dirBrowser.location')} className="-ml-2 mb-2 flex flex-wrap items-center">
                        <Button variant="ghost" size="sm" className="px-2" disabled={loading} onClick={() => void load('')}>{t('dirBrowser.root')}</Button>
                        {breadcrumbs.map(crumb => (
                            <Fragment key={crumb.path}>
                                <span className="text-muted-foreground" aria-hidden="true">/</span>
                                <Button variant="ghost" size="sm" disabled={loading} onClick={() => void load(crumb.path)}
                                    aria-current={crumb.path === directory?.path ? 'location' : undefined} className="max-w-48 shrink px-2">
                                    <span className="truncate">{crumb.name}</span>
                                </Button>
                            </Fragment>
                        ))}
                    </nav>
                    <div className="h-60 overflow-y-auto rounded-xl border p-1" aria-busy={loading}>
                        {error && <p role="alert" className="break-words px-3 py-2.5 text-[13px] text-destructive">{error}</p>}
                        {directory?.dirs?.map(name => (
                            <button key={name} type="button" disabled={loading} onClick={() => openChild(name)}
                                className="flex h-10 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm hover:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring max-sm:h-11">
                                <Folder className="size-4.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                                <span className="min-w-0 flex-1 truncate">{name}</span>
                                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                            </button>
                        ))}
                        {!error && !directory?.dirs?.length && (
                            <p className="flex h-full items-center justify-center px-4 text-center text-sm text-muted-foreground">
                                {t(loading || !directory ? 'dirBrowser.loading' : 'dirBrowser.empty')}
                            </p>
                        )}
                    </div>
                </DialogBody>
                <DialogFooter>
                    <span className="min-w-0 flex-1 truncate text-[13px] text-muted-foreground" title={directory?.path}>{directory?.path}</span>
                    <Button variant="outline" onClick={onClose}>{t('action.cancel')}</Button>
                    <Button disabled={!directory || loading} onClick={() => {
                        if (!directory) return
                        onSelect(directory.path)
                        onClose()
                    }}>{t('dirBrowser.select')}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

export default DirBrowser
