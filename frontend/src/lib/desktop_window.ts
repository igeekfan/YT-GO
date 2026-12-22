import type {CSSProperties} from 'react'
import {backendMode} from './backend_mode'

/** Only the Windows app has no system title bar (see main.go), so only there does the page draw one. */
export const drawsTitleBar = backendMode === 'desktop' && navigator.userAgent.includes('Windows')

type Region = 'caption' | 'minimize' | 'maximize' | 'close'

/**
 * Marks an element as part of the title bar for Windows. A caption area must not contain buttons,
 * because Windows takes every click on it. The draggable value is the fallback for old WebView2 versions.
 */
export function titleBarRegion(region: Region): CSSProperties | undefined {
    if (!drawsTitleBar) return undefined
    return {
        '--wails-non-client-region': region,
        '--wails-draggable': region === 'caption' ? 'drag' : 'no-drag',
    } as CSSProperties
}
