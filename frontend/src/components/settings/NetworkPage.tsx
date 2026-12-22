import {useState} from 'react'
import type {SettingsController} from '../../hooks/useSettingsController'
import {useSettingsForm} from '../../hooks/useSettingsForm'
import {useI18n} from '../../i18n/context'
import type {Settings} from '../../types'
import PageLayout from '../app/PageLayout'
import CookiesInput from '../fields/CookiesInput'
import ProxyInput, {isValidProxy} from '../fields/ProxyInput'
import CookiesHowTo from './CookiesHowTo'
import {SettingsCard, SettingsGroup, SettingsRow} from './SettingsLayout'
import {Badge} from '@/components/ui/badge'

export default function NetworkPage({settings}: {settings: SettingsController}) {
    const {t} = useI18n()
    const {form, change} = useSettingsForm(settings)
    const hasCookies = !!form?.cookiesFile || !!form?.cookiesFrom

    return (
        <PageLayout title={t('nav.network')} className="max-w-[816px]">
            {form && (
                <div className="flex flex-col gap-5">
                    {/* Browser cookie import is temporarily hidden until the desktop integration is reliable. */}
                    <SettingsCard>
                        <div className="space-y-3 px-4.5 py-4">
                            <div>
                                <div className="flex items-center gap-2">
                                    <label htmlFor="settings-cookies" className="text-[15px] font-semibold">Cookies</label>
                                    <Badge variant={hasCookies ? 'success' : 'warning'}>{t(hasCookies ? 'cookies.set' : 'cookies.notSet')}</Badge>
                                </div>
                                <p className="mt-0.5 text-[13px] text-muted-foreground">{t('cookies.purpose')}</p>
                            </div>
                            <CookiesInput id="settings-cookies" value={form.cookiesFile || ''}
                                onChange={cookiesFile => change(cookiesFile ? {cookiesFile, cookiesFrom: ''} : {cookiesFile})} />
                        </div>
                        <div className="space-y-2.5 px-4.5 py-4">
                            <h2 className="text-sm font-semibold">{t('cookies.howTo')}</h2>
                            <CookiesHowTo />
                            <p className="text-[13px] text-muted-foreground">{t('cookies.warning')}</p>
                        </div>
                    </SettingsCard>
                    <ProxyCard form={form} onChange={change} />
                </div>
            )}
        </PageLayout>
    )
}

function ProxyCard({form, onChange}: {form: Settings; onChange: (patch: Partial<Settings>) => void}) {
    const {t} = useI18n()
    // The backend rejects malformed proxies, so only valid drafts are saved.
    const [proxy, setProxy] = useState(form.proxy)
    const [updateProxy, setUpdateProxy] = useState(form.updateProxy || '')
    return (
        <SettingsGroup title={t('network.proxies')}>
            <SettingsCard>
                <SettingsRow label={t('settings.proxy')} hint={t('settings.proxyHint')} htmlFor="settings-proxy">
                    <ProxyInput id="settings-proxy" value={proxy} placeholder="http://127.0.0.1:7890" onChange={value => {
                        setProxy(value)
                        if (isValidProxy(value)) onChange({proxy: value.trim()})
                    }} />
                </SettingsRow>
                <SettingsRow label={t('settings.updateProxy')} hint={t('settings.updateProxyHint')} htmlFor="settings-update-proxy">
                    <ProxyInput id="settings-update-proxy" value={updateProxy} allowDirect placeholder={t('settings.updateProxyPlaceholder')} onChange={value => {
                        setUpdateProxy(value)
                        if (isValidProxy(value, true)) onChange({updateProxy: value.trim()})
                    }} />
                </SettingsRow>
            </SettingsCard>
        </SettingsGroup>
    )
}
