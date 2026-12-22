import {useCallback, useEffect, useRef, useState} from 'react'
import {GetDepStatus, GetFFmpegInstallState, InstallFFmpeg, InstallYtDlp, UpdateDeno} from '../lib/backend'
import {getErrorMessage} from '../lib/errorMessage'

export const COMPONENTS = ['ytdlp', 'ffmpeg', 'deno'] as const
export type ComponentId = (typeof COMPONENTS)[number]

export interface ComponentState {
    status: 'checking' | 'ready' | 'missing' | 'installing' | 'restart' | 'failed'
    percent?: number
    error?: string
}

const FFMPEG_POLL_INTERVAL = 500

/** Finds the external programs a download needs and installs the missing ones. */
export function useComponentSetup(onYtDlpInstalled: () => void) {
    const [states, setStates] = useState<Record<ComponentId, ComponentState>>({
        ytdlp: {status: 'checking'}, ffmpeg: {status: 'checking'}, deno: {status: 'checking'},
    })
    const mounted = useRef(true)

    const setState = useCallback((id: ComponentId, state: ComponentState) => {
        if (mounted.current) setStates(current => ({...current, [id]: state}))
    }, [])

    const installFFmpeg = useCallback(async () => {
        await InstallFFmpeg()
        for (;;) {
            const state = await GetFFmpegInstallState()
            if (state.status === 'failed') throw new Error(state.error)
            if (state.status !== 'running') return
            // The backend goes on when the guide closes, so only the display stops here.
            if (!mounted.current) return
            setState('ffmpeg', {status: 'installing', percent: state.percent})
            await new Promise(resolve => setTimeout(resolve, FFMPEG_POLL_INTERVAL))
        }
    }, [setState])

    useEffect(() => {
        mounted.current = true
        GetDepStatus().then(({ytdlp, ffmpeg, jsRuntime}) => {
            setState('ytdlp', {status: ytdlp.found ? 'ready' : 'missing'})
            setState('ffmpeg', {status: ffmpeg.found ? 'ready' : 'missing'})
            setState('deno', {status: jsRuntime.found ? 'ready' : 'missing'})
        }).catch(error => {
            for (const id of COMPONENTS) setState(id, {status: 'failed', error: getErrorMessage(error)})
        })
        return () => { mounted.current = false }
    }, [setState])

    const isMissing = (id: ComponentId) => states[id].status === 'missing' || states[id].status === 'failed'

    const install = async (id: ComponentId) => {
        setState(id, {status: 'installing'})
        try {
            if (id === 'ytdlp') {
                await InstallYtDlp()
                onYtDlpInstalled()
            } else if (id === 'ffmpeg') {
                await installFFmpeg()
            } else {
                await UpdateDeno()
                // A new Deno can stay invisible until the app starts with the new PATH.
                const {jsRuntime} = await GetDepStatus()
                setState(id, {status: jsRuntime.found ? 'ready' : 'restart'})
                return
            }
            setState(id, {status: 'ready'})
        } catch (error) {
            setState(id, {status: 'failed', error: getErrorMessage(error)})
        }
    }

    return {
        states,
        hasMissing: COMPONENTS.some(isMissing),
        installing: COMPONENTS.some(id => states[id].status === 'installing'),
        allReady: COMPONENTS.every(id => states[id].status === 'ready' || states[id].status === 'restart'),
        installMissing: () => Promise.all(COMPONENTS.filter(isMissing).map(install)),
    }
}
