import {useEffect, useRef, useState, type ReactNode} from 'react'
import {
    Download, KeyRound, Layers, ListTodo, Menu, PanelLeftClose, PanelLeftOpen, SlidersHorizontal, SquareTerminal, type LucideIcon,
} from 'lucide-react'
import {useI18n} from '../../i18n/context'
import {drawsTitleBar, titleBarRegion} from '../../lib/desktop_window'
import {useAppShell, VIEWS, type View} from '../../lib/view'
import AppLogo from './AppLogo'
import {Button} from '@/components/ui/button'
import {DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger} from '@/components/ui/dropdown-menu'
import {Tooltip, TooltipContent, TooltipTrigger} from '@/components/ui/tooltip'
import {cn} from '@/lib/utils'

const ICONS: Record<View, LucideIcon> = {
    download: Download, tasks: ListTodo, plans: Layers, network: KeyRound, settings: SlidersHorizontal,
}
const COLLAPSED_KEY = 'YT-GO-sidebar-collapsed'

const itemClass = 'relative flex h-10 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg px-2.5 text-left text-sm transition-colors hover:bg-foreground/5 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-[current=page]:bg-card aria-[current=page]:font-semibold aria-[current=page]:shadow-sm'
/** Puts a dot or count on the corner of the icon when the label is hidden. */
const cornerClass = 'absolute left-[22px] top-1'

interface Props {
    view: View
    activeCount: number
    needsCookies: boolean
    updateVersion?: string
    logsOpen: boolean
    /** Buttons that stay in the top bar of a narrow window. */
    actions: ReactNode
}

interface NavEntry {
    id: string
    icon: ReactNode
    label: string
    current?: boolean
    expanded?: boolean
    mark?: (className: string) => ReactNode
    onSelect: () => void
}

export default function AppNav({view, activeCount, needsCookies, updateVersion, logsOpen, actions}: Props) {
    const {t} = useI18n()
    const {navigate, openSettings, toggleLogs} = useAppShell()

    const dot = (color: string, label: string) => (className: string) => (
        <>
            <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', color, className)} />
            <span className="sr-only">{label}</span>
        </>
    )
    const marks: Partial<Record<View, NavEntry['mark']>> = {
        tasks: activeCount > 0 ? className => (
            <span className={cn('rounded-md bg-brand px-1.5 text-xs font-medium leading-5 tabular-nums text-brand-foreground', className && `${className} px-1 leading-4`)}>
                {activeCount}<span className="sr-only"> {t('nav.activeTasks')}</span>
            </span>
        ) : undefined,
        network: needsCookies ? dot('bg-warning', t('network.cookiesMissing')) : undefined,
        settings: updateVersion ? dot('bg-brand', t('settings.appUpdateAvailable', {version: updateVersion})) : undefined,
    }
    const pages = VIEWS.map((id): NavEntry => {
        const Icon = ICONS[id]
        return {
            id, icon: <Icon className="size-4.5" />, label: t(`nav.${id}`), current: id === view, mark: marks[id],
            onSelect: () => id === 'settings' && updateVersion ? openSettings('about') : navigate(id),
        }
    })

    const tools: NavEntry[] = [
        {id: 'logs', icon: <SquareTerminal className="size-4.5" />, label: t('nav.logs'), expanded: logsOpen, onSelect: toggleLogs},
    ]

    return (
        <>
            <Sidebar pages={pages} tools={tools} />
            <TopBar pages={pages} tools={tools} actions={actions} />
        </>
    )
}

function NavIcon({children}: {children: ReactNode}) {
    return <span aria-hidden="true" className="grid size-4.5 shrink-0 place-items-center">{children}</span>
}

function Sidebar({pages, tools}: {pages: NavEntry[]; tools: NavEntry[]}) {
    const {t} = useI18n()
    const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSED_KEY) === 'true')

    const toggle = () => {
        setCollapsed(!collapsed)
        localStorage.setItem(COLLAPSED_KEY, String(!collapsed))
    }
    // Rows keep their place while the sidebar folds, so only the words go away.
    const row = ({id, icon, label, current, expanded, mark, onSelect}: NavEntry) => (
        <SidebarHint key={id} label={label} enabled={collapsed}>
            <button type="button" aria-current={current ? 'page' : undefined} aria-expanded={expanded}
                className={cn(itemClass, 'w-full overflow-hidden')} onClick={onSelect}>
                <NavIcon>{icon}</NavIcon>
                <span className={cn('min-w-0 flex-1 truncate transition-opacity', collapsed && 'opacity-0')}>{label}</span>
                {mark?.(collapsed ? cornerClass : '')}
            </button>
        </SidebarHint>
    )
    const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose
    const toggleLabel = t(collapsed ? 'nav.expand' : 'nav.collapse')

    return (
        <nav aria-label={t('nav.label')}
            className={cn('flex shrink-0 flex-col overflow-hidden border-r transition-[width] duration-200 max-sidebar:hidden', collapsed ? 'w-16' : 'w-53')}>
            <div className="flex h-11 shrink-0 items-center gap-1 pl-[13px]">
                <SidebarHint label={toggleLabel} enabled>
                    <Button variant="ghost" size="icon" className="shrink-0 text-muted-foreground" aria-expanded={!collapsed} aria-label={toggleLabel} onClick={toggle}>
                        <ToggleIcon className="size-4.5" aria-hidden="true" />
                    </Button>
                </SidebarHint>
                <div className="flex h-full min-w-0 flex-1 items-center gap-2 overflow-hidden pl-1" style={titleBarRegion('caption')}>
                    {!collapsed && (
                        <>
                            <AppLogo className="size-5.5 shrink-0" />
                            <span className="truncate text-[15px] font-semibold">{t('app.title')}</span>
                        </>
                    )}
                </div>
            </div>
            <div className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto overflow-x-hidden px-3 pb-3.5 pt-1 [scrollbar-width:none]">
                {pages.map(row)}
                <div className="mt-auto flex flex-col gap-0.5 pt-4">{tools.map(row)}</div>
            </div>
        </nav>
    )
}

function SidebarHint({label, enabled, children}: {label: string; enabled: boolean; children: ReactNode}) {
    return (
        <Tooltip open={enabled ? undefined : false}>
            <TooltipTrigger asChild>{children}</TooltipTrigger>
            <TooltipContent side="right" sideOffset={8}>{label}</TooltipContent>
        </Tooltip>
    )
}

/** Replaces the sidebar in narrow windows. The words go away when they do not fit, and the menu still has them. */
function TopBar({pages, tools, actions}: {pages: NavEntry[]; tools: NavEntry[]; actions: ReactNode}) {
    const {t} = useI18n()
    const slotRef = useRef<HTMLDivElement>(null)
    const fullRef = useRef<HTMLDivElement>(null)
    const [iconsOnly, setIconsOnly] = useState(false)

    useEffect(() => {
        const slot = slotRef.current
        const full = fullRef.current
        if (!slot || !full) return
        const observer = new ResizeObserver(() => setIconsOnly(full.offsetWidth > slot.clientWidth))
        observer.observe(slot)
        observer.observe(full)
        return () => observer.disconnect()
    }, [])

    const menuItem = ({id, icon, label, current, mark, onSelect}: NavEntry) => (
        <DropdownMenuItem key={id} aria-current={current ? 'page' : undefined} className="min-h-10 aria-[current=page]:font-semibold" onSelect={onSelect}>
            <NavIcon>{icon}</NavIcon>
            <span className="min-w-0 flex-1 truncate">{label}</span>
            {mark?.('')}
        </DropdownMenuItem>
    )

    return (
        <header className="relative flex h-12 shrink-0 items-center gap-1 border-b pl-3 sidebar:hidden">
            <div className="grid h-full shrink-0 place-items-center pr-2" style={titleBarRegion('caption')}><AppLogo className="size-6" /></div>
            <div ref={slotRef} className="flex h-full min-w-0 flex-1 items-center">
                <nav aria-label={t('nav.label')} className="flex min-w-0 gap-0.5">
                    {pages.map(({id, icon, label, current, mark, onSelect}) => (
                        <button key={id} type="button" aria-current={current ? 'page' : undefined} aria-label={iconsOnly ? label : undefined}
                            title={iconsOnly ? label : undefined} className={cn(itemClass, 'h-9 gap-2', current && 'min-w-0 shrink')} onClick={onSelect}>
                            <NavIcon>{icon}</NavIcon>
                            {(!iconsOnly || current) && <span className={cn('truncate', iconsOnly && 'max-[620px]:hidden')}>{label}</span>}
                            {mark?.(iconsOnly ? cornerClass : '')}
                        </button>
                    ))}
                </nav>
                <div className="h-full flex-1" style={titleBarRegion('caption')} />
            </div>
            {/* Measures the bar with every word shown. */}
            <div className="pointer-events-none invisible absolute left-0 top-0 h-0 overflow-hidden" aria-hidden="true">
                <div ref={fullRef} className="flex w-max gap-0.5 pr-4">
                    {pages.map(({id, icon, label, mark}) => (
                        <span key={id} className={cn(itemClass, 'gap-2 font-semibold')}><NavIcon>{icon}</NavIcon>{label}{mark?.('')}</span>
                    ))}
                </div>
            </div>
            {actions}
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className={cn('shrink-0', !drawsTitleBar && 'mr-2')} aria-label={t('nav.menu')}>
                        <Menu className="size-4.5" aria-hidden="true" />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                    {iconsOnly && <div className="mb-1 border-b pb-1">{pages.map(menuItem)}</div>}
                    {tools.map(menuItem)}
                </DropdownMenuContent>
            </DropdownMenu>
            {/* Room for the window buttons. */}
            {drawsTitleBar && <div className="w-[138px] shrink-0" />}
        </header>
    )
}
