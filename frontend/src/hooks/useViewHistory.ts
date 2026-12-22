import {useCallback, useEffect, useState} from 'react'
import {VIEWS, type View} from '../lib/view'

function currentView(): View {
    const stored = window.history.state?.ytGoView
    return VIEWS.find(view => view === stored) ?? 'download'
}

/** Keeps the open page in the browser history, so the back button returns to the previous page. */
export function useViewHistory() {
    const [view, setView] = useState<View>(currentView)

    useEffect(() => {
        const handlePopState = () => setView(currentView())
        window.addEventListener('popstate', handlePopState)
        return () => window.removeEventListener('popstate', handlePopState)
    }, [])

    const navigate = useCallback((next: View) => {
        if (currentView() !== next) {
            window.history.pushState({...(window.history.state ?? {}), ytGoView: next}, '', window.location.href)
        }
        setView(next)
    }, [])

    return {view, navigate}
}
