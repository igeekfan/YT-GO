import {useId, useRef, useState} from 'react'
import {ChevronRight, CircleCheck, RefreshCw} from 'lucide-react'
import {COMPONENTS, useComponentSetup, type ComponentState} from '../hooks/useComponentSetup'
import type {SettingsController, Theme} from '../hooks/useSettingsController'
import {LANGUAGES, useI18n, type Lang} from '../i18n/context'
import {getWebConfig} from '../lib/backend'
import {splitErrorMessage, toastError} from '../lib/errorMessage'
import CookiesInput from './fields/CookiesInput'
import DirectoryInput from './fields/DirectoryInput'
import ProxyInput, {isValidProxy} from './fields/ProxyInput'
import CookiesHowTo from './settings/CookiesHowTo'
import {Badge, type BadgeProps} from '@/components/ui/badge'
import {Button} from '@/components/ui/button'
import {Collapsible, CollapsibleContent, CollapsibleTrigger} from '@/components/ui/collapsible'
import {Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle} from '@/components/ui/dialog'
import {Label} from '@/components/ui/label'
import {Progress} from '@/components/ui/progress'
import {SegmentedControl} from '@/components/ui/segmented-control'
import {Select, SelectContent, SelectItem, SelectTrigger, SelectValue} from '@/components/ui/select'

const STEPS = [1, 2, 3] as const

const BADGE_VARIANT: Record<ComponentState['status'], BadgeProps['variant']> = {
    checking: 'outline', ready: 'success', restart: 'success', missing: 'warning', installing: 'secondary', failed: 'destructive',
}

interface Props {
    settings: SettingsController
    /** The first start needs a folder, so the guide can be left only when it is opened again. */
    closable: boolean
    onYtDlpUpdated: () => void
    onClose: () => void
}

export default function SetupWizard({settings, closable, onYtDlpUpdated, onClose}: Props) {
    const {t} = useI18n()
    const id = useId()
    const {currentSettings, theme, setTheme, lang, setLang} = settings
    const [step, setStep] = useState<number>(1)
    const [outputDir, setOutputDir] = useState(currentSettings?.outputDir ?? '')
    const [cookiesFile, setCookiesFile] = useState(currentSettings?.cookiesFile ?? '')
    const [proxy, setProxy] = useState(currentSettings?.proxy ?? '')
    const [saving, setSaving] = useState(false)
    const components = useComponentSetup(onYtDlpUpdated)
    const before = useRef({theme, lang})
    const hasFixedDir = getWebConfig()?.hasFixedDir ?? false

    const close = () => {
        setTheme(before.current.theme)
        setLang(before.current.lang)
        onClose()
    }

    const complete = async () => {
        setSaving(true)
        try {
            await settings.saveSetupSettings({
                language: lang, theme, proxy: proxy.trim(),
                ...(!hasFixedDir && {outputDir: outputDir.trim()}),
                ...(cookiesFile ? {cookiesFile, cookiesFrom: ''} : {cookiesFile}),
            })
            onClose()
        } catch (error) {
            toastError(t('settings.saveFailed'), error)
            setSaving(false)
        }
    }

    const nextDisabled = step === 1 ? !hasFixedDir && !outputDir.trim() : step === 2 ? components.installing : saving || !isValidProxy(proxy)
    const nextLabel = step === 3 ? (saving ? 'settings.saving' : 'setup.start') : step === 2 && components.hasMissing ? 'setup.later' : 'setup.next'

    return (
        <Dialog open onOpenChange={open => { if (!open && closable && !saving) close() }}>
            <DialogContent hideClose={!closable} onPointerDownOutside={event => event.preventDefault()}>
                <div aria-hidden="true" className="flex gap-1.5 pl-5.5 pr-14 pt-5.5">
                    {STEPS.map(value => <span key={value} className={`h-1 flex-1 rounded-full ${value <= step ? 'bg-primary' : 'bg-muted'}`} />)}
                </div>
                <DialogHeader>
                    <DialogTitle>{t(`setup.step${step}Title`)}</DialogTitle>
                    <DialogDescription>{t(`setup.step${step}Description`)}</DialogDescription>
                </DialogHeader>
                <DialogBody className="space-y-4 sm:min-h-62">
                    {step === 1 && (
                        <>
                            <div className="space-y-1.5">
                                <Label htmlFor={`${id}-language`}>{t('settings.language')}</Label>
                                <Select value={lang} onValueChange={value => setLang(value as Lang)}>
                                    <SelectTrigger id={`${id}-language`}><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        {LANGUAGES.map(({code, label}) => <SelectItem key={code} value={code}>{label}</SelectItem>)}
                                    </SelectContent>
                                </Select>
                            </div>
                            {!hasFixedDir && (
                                <div className="space-y-1.5">
                                    <Label htmlFor={`${id}-directory`}>{t('setup.selectDir')}</Label>
                                    <DirectoryInput id={`${id}-directory`} value={outputDir} onChange={setOutputDir} />
                                </div>
                            )}
                            <div className="space-y-1.5">
                                <div className="text-sm font-medium leading-5">{t('settings.theme')}</div>
                                <SegmentedControl<Theme> label={t('settings.theme')} value={theme} onChange={setTheme} className="w-full"
                                    options={[{value: 'light', label: t('app.theme.light')}, {value: 'dark', label: t('app.theme.dark')}]} />
                            </div>
                        </>
                    )}
                    {step === 2 && (
                        <>
                            <ul className="divide-y rounded-xl border">
                                {COMPONENTS.map(component => {
                                    const {status, percent, error} = components.states[component]
                                    return (
                                        <li key={component} className="px-3.5 py-2.5">
                                            <div className="flex items-center gap-2.5">
                                                <div className="min-w-0 flex-1">
                                                    <div className="text-sm font-medium">{t(`component.${component}`)}</div>
                                                    <div className="text-[13px] text-muted-foreground">{t(`component.${component}Hint`)}</div>
                                                </div>
                                                <Badge variant={BADGE_VARIANT[status]}>{t(`component.status.${status}`)}</Badge>
                                            </div>
                                            {status === 'installing' && percent !== undefined && (
                                                <Progress value={percent} aria-label={t('component.status.installing')} className="mt-2 h-1" />
                                            )}
                                            {status === 'restart' && <p className="mt-1 text-[13px] text-muted-foreground">{t('component.restartHint')}</p>}
                                            {error && <p role="alert" className="mt-1 text-[13px] text-destructive [overflow-wrap:anywhere]">{splitErrorMessage(error).summary}</p>}
                                        </li>
                                    )
                                })}
                            </ul>
                            {(components.hasMissing || components.installing) && (
                                <Button disabled={components.installing} onClick={() => void components.installMissing()}>
                                    {components.installing && <RefreshCw className="size-4 animate-spin" aria-hidden="true" />}
                                    {t(components.installing ? 'ytdlp.installing' : 'setup.installAll')}
                                </Button>
                            )}
                            {components.allReady && (
                                <p role="status" className="flex items-center gap-2 text-sm text-success">
                                    <CircleCheck className="size-4 shrink-0" aria-hidden="true" />{t('setup.allReady')}
                                </p>
                            )}
                        </>
                    )}
                    {step === 3 && (
                        <>
                            <div className="space-y-1.5">
                                <Label htmlFor={`${id}-cookies`}>{t('settings.cookiesFile')}</Label>
                                <CookiesInput id={`${id}-cookies`} value={cookiesFile} onChange={setCookiesFile} />
                                <p className="text-[13px] text-muted-foreground">{t('cookies.purpose')}</p>
                                <Collapsible>
                                    <CollapsibleTrigger className="group -ml-1 flex items-center gap-1 rounded-md px-1 py-1 text-[13px] font-medium focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring max-sm:py-2.5">
                                        <ChevronRight className="size-3.5 transition-transform group-data-[state=open]:rotate-90" aria-hidden="true" />
                                        {t('cookies.howTo')}
                                    </CollapsibleTrigger>
                                    <CollapsibleContent className="mt-1 rounded-lg bg-muted px-3.5 py-3"><CookiesHowTo /></CollapsibleContent>
                                </Collapsible>
                            </div>
                            <div className="space-y-1.5">
                                <Label htmlFor={`${id}-proxy`}>{t('settings.proxy')}</Label>
                                <ProxyInput id={`${id}-proxy`} value={proxy} onChange={setProxy} placeholder="http://127.0.0.1:7890" />
                                <p className="text-[13px] text-muted-foreground">{t('settings.proxyHint')}</p>
                            </div>
                        </>
                    )}
                </DialogBody>
                <DialogFooter>
                    <span className="flex-1 text-[13px] text-muted-foreground">{t('setup.progress', {step, total: STEPS.length})}</span>
                    {step > 1 && <Button variant="outline" onClick={() => setStep(step - 1)} disabled={saving}>{t('setup.back')}</Button>}
                    <Button disabled={nextDisabled} onClick={() => step === 3 ? void complete() : setStep(step + 1)}>{t(nextLabel)}</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
