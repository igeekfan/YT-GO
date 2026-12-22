import {useEffect, useState} from 'react'
import {ExternalLink} from 'lucide-react'
import {GetAboutInfo} from '../../lib/backend'
import {useI18n} from '../../i18n/context'
import {useAppShell} from '../../lib/view'
import type {AppUpdate} from '../../hooks/useAppUpdate'
import {Button} from '@/components/ui/button'
import {ConfirmDialog} from '@/components/ui/confirm-dialog'
import AppUpdateRow from './AppUpdateRow'
import {SettingsCard, SettingsRow} from './SettingsLayout'

type AboutInfo = Awaited<ReturnType<typeof GetAboutInfo>>

interface Props {
    appUpdate: AppUpdate
    resetting: boolean
    resetDisabled: boolean
    onReset: () => void
}

const linkClass = 'min-w-0 break-words text-sm underline underline-offset-4 hover:no-underline'

export default function AboutSection({appUpdate, resetting, resetDisabled, onReset}: Props) {
    const {t} = useI18n()
    const {openGuide} = useAppShell()
    const [about, setAbout] = useState<AboutInfo | null>(null)
    const [confirmingReset, setConfirmingReset] = useState(false)
    useEffect(() => { void GetAboutInfo().then(setAbout).catch(console.error) }, [])

    return (
        <>
            <SettingsCard>
                <SettingsRow label={t('guide.title')} hint={t('guide.hint')}>
                    <Button variant="outline" onClick={openGuide}>{t('guide.open')}</Button>
                </SettingsRow>
                <AppUpdateRow appUpdate={appUpdate} />
                {about && (
                    <>
                        <SettingsRow label={t('settings.github')} hint={t('about.feedback')}>
                            <a className={linkClass} href={about.githubUrl} target="_blank" rel="noopener noreferrer">
                                {about.githubRepo} <ExternalLink className="inline size-3" aria-hidden="true" />
                            </a>
                        </SettingsRow>
                        <SettingsRow label={t('settings.authorEmail')}>
                            <a className={linkClass} href={`mailto:${about.authorEmail}`}>{about.authorEmail}</a>
                        </SettingsRow>
                        <SettingsRow label={t('settings.systemVersion')}>
                            <span className="min-w-0 break-words text-sm">{about.systemVersion}</span>
                        </SettingsRow>
                    </>
                )}
            </SettingsCard>
            <SettingsCard>
                <SettingsRow label={t('settings.reset')} hint={t('settings.resetHint')}>
                    <Button variant="outline" className="text-destructive hover:text-destructive" disabled={resetting || resetDisabled}
                        onClick={() => setConfirmingReset(true)}>
                        {t(resetting ? 'settings.resetting' : 'settings.resetAction')}
                    </Button>
                </SettingsRow>
            </SettingsCard>
            <ConfirmDialog open={confirmingReset} onOpenChange={setConfirmingReset} onConfirm={onReset}
                title={t('settings.resetConfirmTitle')} description={t('settings.resetConfirmDescription')} confirmLabel={t('settings.reset')} />
        </>
    )
}
