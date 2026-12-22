import type {ReactNode} from 'react'
import {drawsTitleBar, titleBarRegion} from '../../lib/desktop_window'

/** The top row beside the sidebar: where the user is, and room for the window buttons. The page keeps the real heading. */
export default function TitleRow({path, actions}: {path: string[]; actions: ReactNode}) {
    return (
        <div className="flex h-11 shrink-0 items-center gap-1 max-sidebar:hidden">
            <div className="flex h-full min-w-0 flex-1 items-center gap-2 pl-7 text-[15px]" style={titleBarRegion('caption')} aria-hidden="true">
                {path.map((label, index) => (
                    <span key={label} className="contents">
                        {index > 0 && <span className="text-muted-foreground">/</span>}
                        <span className={index === path.length - 1 ? 'truncate font-semibold' : 'shrink-0 text-muted-foreground'}>{label}</span>
                    </span>
                ))}
            </div>
            {actions}
            {/* Room for the window buttons. */}
            <div className={drawsTitleBar ? 'w-[142px] shrink-0' : 'w-6 shrink-0'} />
        </div>
    )
}
