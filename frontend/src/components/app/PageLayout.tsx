import type {ReactNode} from 'react'
import {cn} from '@/lib/utils'

interface Props {
    title: string
    actions?: ReactNode
    className?: string
    children: ReactNode
}

export default function PageLayout({title, actions, className, children}: Props) {
    return (
        <div className={cn('mx-auto w-full px-3.5 pb-6 pt-3.5 md:px-7 md:pt-6 sidebar:pt-2', className)}>
            {/* Beside the sidebar, the title row above the page shows the title. */}
            <header className={cn('mb-4 flex min-h-9 flex-wrap items-center justify-end gap-2', !actions && 'sidebar:m-0 sidebar:min-h-0')}>
                <h1 className="min-w-0 flex-1 text-xl font-semibold sidebar:sr-only">{title}</h1>
                {actions}
            </header>
            {children}
        </div>
    )
}
