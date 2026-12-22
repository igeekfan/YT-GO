import React from 'react'
import {createRoot} from 'react-dom/client'
import './styles/globals.css'
import App from './App'
import ErrorBoundary from './components/ErrorBoundary'
import WindowControls from './components/app/WindowControls'
import {I18nProvider} from './i18n/context'
import {Toaster} from '@/components/ui/sonner'
import {TooltipProvider} from '@/components/ui/tooltip'

const container = document.getElementById('root')

const root = createRoot(container!)

root.render(
    <React.StrictMode>
        <I18nProvider>
            <TooltipProvider>
                <ErrorBoundary>
                    <App/>
                </ErrorBoundary>
            </TooltipProvider>
            <WindowControls />
            {/* The main buttons sit at the bottom right of a page, so messages stay to the left of them. */}
            <Toaster position="bottom-left" offset={{top: 52, bottom: 24, left: 236}} mobileOffset={{top: 56, bottom: 76}} />
        </I18nProvider>
    </React.StrictMode>
)
