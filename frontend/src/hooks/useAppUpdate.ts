import {useCallback, useEffect, useRef, useState} from 'react'
import {toast} from 'sonner'
import {
    backendMode, CancelUpdateDownload, CheckForUpdate, GetCurrentVersion, GetReleaseNotes, GetUpdateState, InstallUpdate, OpenReleasePage,
    StartUpdateDownload,
} from '../lib/backend'
import {useI18n} from '../i18n/context'
import type {AuthStatus} from '../lib/auth'
import {getErrorMessage, toastError} from '../lib/errorMessage'
import {compareVersions} from '../lib/releaseNotes'

type UpdateInfo = Awaited<ReturnType<typeof CheckForUpdate>>
type UpdateState = Awaited<ReturnType<typeof GetUpdateState>>
type ReleaseNotesPage = Awaited<ReturnType<typeof GetReleaseNotes>>
/** A new version, the update that just finished, or the whole changelog. */
type UpdateDialogKind = 'update' | 'updated' | 'history'

const FIRST_CHECK_DELAY = 3000
const CHECK_INTERVAL = 6 * 60 * 60 * 1000
const POLL_INTERVAL = 500
/** Next to the button that starts the check. */
const TOAST_PLACE = {position: 'top-right'} as const
const NO_NOTES: ReleaseNotesPage & {page: number} = {items: [], hasMore: true, page: 0}

export function useAppUpdate(authStatus: AuthStatus, activeDownloads: number) {
    const {t} = useI18n()
    const [currentVersion, setCurrentVersion] = useState('')
    const [info, setInfo] = useState<UpdateInfo | null>(null)
    const [checking, setChecking] = useState(false)
    const [installing, setInstalling] = useState(false)
    // The download runs in the backend. This is a copy of its progress.
    const [download, setDownload] = useState<UpdateState | null>(null)
    const [error, setError] = useState('')
    const [dialog, setDialog] = useState<UpdateDialogKind | null>(null)
    const [updated, setUpdated] = useState<UpdateState | null>(null)
    const [confirming, setConfirming] = useState(false)
    // The pages of the changelog that were loaded so far.
    const [notes, setNotes] = useState(NO_NOTES)
    const [notesLoading, setNotesLoading] = useState(false)
    const [notesError, setNotesError] = useState('')
    const downloading = download?.status === 'downloading'
    const ready = download?.status === 'ready'
    const canInstall = backendMode === 'desktop' && info?.canInstall === true

    const describe = useCallback((title: string, cause: unknown) => [title, getErrorMessage(cause)].filter(Boolean).join(': '), [])

    const runningCheck = useRef<Promise<UpdateInfo> | null>(null)
    const fetchInfo = useCallback(() => {
        runningCheck.current ??= (async () => {
            setChecking(true)
            try {
                const found = await CheckForUpdate()
                setInfo(found)
                return found
            } finally {
                runningCheck.current = null
                setChecking(false)
            }
        })()
        return runningCheck.current
    }, [])

    const check = async () => {
        setError('')
        try {
            await fetchInfo()
        } catch (cause) {
            setError(describe(t('settings.appUpdateCheckError'), cause))
        }
    }

    const loadedNotes = useRef(NO_NOTES)
    const notesRequest = useRef(0)
    const oldestNeeded = useRef('')
    /** Loads the next page, and goes on until the notes reach the version that the dialog starts from. */
    const loadNotes = useCallback(async () => {
        const request = ++notesRequest.current
        const from = oldestNeeded.current
        setNotesLoading(true)
        setNotesError('')
        try {
            let loaded = loadedNotes.current
            do {
                const next = await GetReleaseNotes(loaded.page + 1)
                if (request !== notesRequest.current) return
                // A version published in the meantime moves the others to a later page.
                const added = next.items.filter(({version}) => !loaded.items.some(item => item.version === version))
                loaded = {items: [...loaded.items, ...added], hasMore: next.hasMore, page: loaded.page + 1}
                loadedNotes.current = loaded
                setNotes(loaded)
            } while (loaded.hasMore && from && !reaches(loaded, from))
        } catch (cause) {
            if (request === notesRequest.current) setNotesError(getErrorMessage(cause))
        } finally {
            if (request === notesRequest.current) setNotesLoading(false)
        }
    }, [])

    /** Opens the dialog with the notes back to from. Without from it starts with the first page. */
    const showDialog = useCallback((kind: UpdateDialogKind, latest?: string, from = '') => {
        setDialog(kind)
        oldestNeeded.current = from
        // GitHub limits how often it can be asked, so the notes are kept until a new version comes out.
        if (latest && !loadedNotes.current.items.some(({version}) => version === latest)) {
            loadedNotes.current = NO_NOTES
            setNotes(NO_NOTES)
        }
        const loaded = loadedNotes.current
        if (loaded.page === 0 || (from && loaded.hasMore && !reaches(loaded, from))) void loadNotes()
    }, [loadNotes])

    const openUpdate = (found = info) => {
        if (found) showDialog('update', found.latestVersion, found.currentVersion)
    }
    const openHistory = () => showDialog('history', info?.latestVersion)

    /** The check from the title bar, which has no room for a message of its own. */
    const checkNow = async () => {
        try {
            const found = await fetchInfo()
            if (found.hasUpdate) openUpdate(found)
            else toast.success(t('settings.appUpdateUpToDate'), {description: `v${found.currentVersion}`, ...TOAST_PLACE})
        } catch (cause) {
            toastError(t('settings.appUpdateCheckError'), cause, TOAST_PLACE)
        }
    }

    useEffect(() => {
        if (authStatus !== 'ready') return
        GetCurrentVersion().then(setCurrentVersion).catch(console.error)
        const run = () => void fetchInfo().catch(console.error)
        const first = setTimeout(run, FIRST_CHECK_DELAY)
        const repeat = setInterval(run, CHECK_INTERVAL)
        return () => {
            clearTimeout(first)
            clearInterval(repeat)
        }
    }, [authStatus, fetchInfo])

    // Says once how the update before this start went.
    const resultShown = useRef(false)
    useEffect(() => {
        if (authStatus !== 'ready' || backendMode !== 'desktop' || resultShown.current) return
        resultShown.current = true
        GetUpdateState().then(state => {
            if (state.status === 'succeeded') {
                setUpdated(state)
                showDialog('updated', state.version, state.previousVersion || state.version)
            } else if (state.status === 'failed') toastError(t('settings.appUpdateError'), state.error, TOAST_PLACE)
            else setDownload(state)
        }).catch(console.error)
    }, [authStatus, showDialog, t])

    const install = async () => {
        setConfirming(false)
        setError('')
        setInstalling(true)
        try {
            await InstallUpdate()
            // The app is closing now, so the button stays off.
            if (!info?.restartsApp) setInstalling(false)
        } catch (cause) {
            setInstalling(false)
            setError(describe(t('settings.appUpdateError'), cause))
            openUpdate()
            GetUpdateState().then(setDownload).catch(console.error)
        }
    }

    /** Installs the downloaded version, but asks first when that would stop running tasks. */
    const installWhenSafe = () => {
        if (info?.restartsApp && activeDownloads > 0) setConfirming(true)
        else void install()
    }

    // One click downloads, installs and restarts. The last two follow here.
    const installAfterDownload = useRef(false)
    const downloadEnded = useRef((_state: UpdateState) => {})
    useEffect(() => {
        downloadEnded.current = state => {
            const wanted = installAfterDownload.current
            installAfterDownload.current = false
            if (state.status === 'failed') setError(describe(t('settings.appUpdateDownloadError'), state.error))
            else if (state.status === 'ready' && wanted) installWhenSafe()
        }
    })
    useEffect(() => {
        if (!downloading) return
        let ended = false
        const timer = setInterval(() => {
            GetUpdateState().then(state => {
                if (ended) return
                setDownload(state)
                if (state.status === 'downloading') return
                ended = true
                downloadEnded.current(state)
            }).catch(console.error)
        }, POLL_INTERVAL)
        return () => {
            ended = true
            clearInterval(timer)
        }
    }, [downloading])

    const update = async () => {
        if (ready) {
            installWhenSafe()
            return
        }
        setError('')
        try {
            await StartUpdateDownload()
            installAfterDownload.current = true
            setDownload({...await GetUpdateState(), status: 'downloading'})
        } catch (cause) {
            setError(describe(t('settings.appUpdateDownloadError'), cause))
        }
    }

    const cancelDownload = () => void CancelUpdateDownload().catch(console.error)
    const openReleasePage = () => void OpenReleasePage().catch(cause => setError(getErrorMessage(cause)))
    const percent = download && download.total > 0 ? Math.floor(download.downloaded * 100 / download.total) : 0

    return {
        currentVersion, info, checking, download, downloading, ready, percent, installing, error, canInstall, activeDownloads,
        dialog, updated, confirming, notes, notesLoading, notesError,
        check, checkNow, loadNotes, openUpdate, openHistory, update, install, cancelDownload, openReleasePage,
        closeDialog: () => setDialog(null), cancelConfirm: () => setConfirming(false),
    }
}

function reaches({items}: ReleaseNotesPage, version: string): boolean {
    return items.some(item => compareVersions(item.version, version) <= 0)
}

export type AppUpdate = ReturnType<typeof useAppUpdate>
