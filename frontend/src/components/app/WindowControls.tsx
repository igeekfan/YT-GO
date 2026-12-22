import {useEffect, useState} from 'react'
import {Copy, Minus, Square, X} from 'lucide-react'
import {useI18n} from '../../i18n/context'
import {drawsTitleBar, titleBarRegion} from '../../lib/desktop_window'

type WindowAPI = typeof import('@wailsio/runtime').Window

const buttonClass = 'grid h-11 w-[46px] place-items-center max-sidebar:h-12 transition-colors hover:bg-foreground/10 active:bg-foreground/15'

function callWindow(call: (api: WindowAPI) => Promise<unknown>) {
    import('@wailsio/runtime').then(({Window}) => call(Window)).catch(console.error)
}

/** The minimise, maximise and close buttons of the Windows app, above every page and dialog. */
export default function WindowControls() {
    const {t} = useI18n()
    const [maximised, setMaximised] = useState(false)

    useEffect(() => {
        if (!drawsTitleBar) return
        const update = () => callWindow(async api => setMaximised(await api.IsMaximised()))
        update()
        window.addEventListener('resize', update)
        return () => window.removeEventListener('resize', update)
    }, [])

    if (!drawsTitleBar) return null
    const MaximiseIcon = maximised ? Copy : Square

    return (
        // A dialog closes on clicks and focus outside it, so these buttons keep both to themselves.
        <div className="pointer-events-auto fixed right-0 top-0 z-60 flex" onPointerDown={event => event.stopPropagation()} onMouseDown={event => event.preventDefault()}>
            <button type="button" tabIndex={-1} className={buttonClass} style={titleBarRegion('minimize')}
                aria-label={t('window.minimise')} onClick={() => callWindow(api => api.Minimise())}>
                <Minus className="size-4" strokeWidth={1.5} aria-hidden="true" />
            </button>
            <button type="button" tabIndex={-1} className={buttonClass} style={titleBarRegion('maximize')}
                aria-label={t(maximised ? 'window.restore' : 'window.maximise')} onClick={() => callWindow(api => api.ToggleMaximise())}>
                <MaximiseIcon className={maximised ? 'size-3.5 -scale-x-100' : 'size-3.5'} strokeWidth={1.5} aria-hidden="true" />
            </button>
            <button type="button" tabIndex={-1} className={`${buttonClass} hover:bg-[#c42b1c] hover:text-white active:bg-[#a32318] active:text-white`}
                style={titleBarRegion('close')} aria-label={t('action.close')} onClick={() => callWindow(api => api.Close())}>
                <X className="size-4" strokeWidth={1.5} aria-hidden="true" />
            </button>
        </div>
    )
}
