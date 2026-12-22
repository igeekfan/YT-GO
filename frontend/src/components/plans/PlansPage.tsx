import {useEffect, useState} from 'react'
import {Plus} from 'lucide-react'
import type {SettingsController} from '../../hooks/useSettingsController'
import {useI18n} from '../../i18n/context'
import {getWebConfig} from '../../lib/backend'
import {createDownloadProfile, createUniqueName, DATE_FILENAME_TEMPLATE, saveToList} from '../../lib/downloadProfiles'
import {getErrorMessage} from '../../lib/errorMessage'
import {useLatestValueSaver} from '../../lib/useLatestValueSaver'
import {useAppShell} from '../../lib/view'
import type {DownloadProfile} from '../../types'
import PageLayout from '../app/PageLayout'
import PlanEditor from './PlanEditor'
import {Button} from '@/components/ui/button'
import {ConfirmDialog} from '@/components/ui/confirm-dialog'

const TEMPLATES: ReadonlyArray<{id: string; plan: Partial<DownloadProfile>; folder?: boolean}> = [
    {id: 'audio', plan: {quality: 'audio', audioFormat: 'm4a', writeSubtitles: false}, folder: true},
    {id: 'archive', plan: {quality: 'best', videoContainer: 'mkv', writeSubtitles: true, embedSubtitles: true, embedChapters: true, saveThumbnail: true}},
    {id: 'phone', plan: {quality: '720p', videoContainer: 'mp4'}},
    {id: 'channel', plan: {quality: '1080p', filenameTemplate: DATE_FILENAME_TEMPLATE, autoApply: 'collection'}},
]

interface Props {
    settings: SettingsController
    onUsePlan: (id: string) => void
}

export default function PlansPage({settings, onUsePlan}: Props) {
    const {t} = useI18n()
    const {navigate} = useAppShell()
    const {currentSettings, downloadProfiles, saveDownloadProfiles} = settings
    // The page owns the list while it is open and saves every change on its own.
    const [plans, setPlans] = useState(downloadProfiles.items ?? [])
    const [selectedId, setSelectedId] = useState(plans[0]?.id)
    const [error, setError] = useState('')
    const [deleting, setDeleting] = useState(false)
    const hasFixedDir = getWebConfig()?.hasFixedDir ?? false
    const selected = plans.find(plan => plan.id === selectedId)

    const {schedule, flush} = useLatestValueSaver<DownloadProfile[], void>({
        save: items => saveDownloadProfiles(({selectedId}) => ({selectedId, items: items.map(item => ({
            ...item,
            outputDir: item.outputDir.trim(),
            filenameTemplate: item.filenameTemplate.trim(),
            subtitleLangs: item.subtitleLangs.trim(),
        }))})),
        onSaved: () => setError(''),
        onError: cause => setError(getErrorMessage(cause) || t('settings.saveFailed')),
        delay: 400,
    })
    useEffect(() => () => { void flush() }, [flush])

    if (!currentSettings) return null

    const commit = (items: DownloadProfile[]) => {
        setPlans(items)
        schedule(items)
    }

    const add = (name: string, values: Partial<DownloadProfile> = {}) => {
        const plan = {...createDownloadProfile(currentSettings), ...values, name: createUniqueName(plans, name)}
        commit(saveToList(plans, plan))
        setSelectedId(plan.id)
    }

    const addTemplate = ({id, plan, folder}: (typeof TEMPLATES)[number]) => {
        const base = currentSettings.outputDir.replace(/[\\/]+$/, '')
        const outputDir = folder && base && !hasFixedDir ? base + (base.includes('\\') ? '\\' : '/') + 'Audio' : ''
        add(t(`profile.template.${id}`), {...plan, outputDir})
    }

    const remove = () => {
        const index = plans.findIndex(plan => plan.id === selectedId)
        const next = plans.filter(plan => plan.id !== selectedId)
        commit(next)
        setSelectedId(next[Math.min(index, next.length - 1)]?.id)
    }

    const useForDownload = async (id: string) => {
        await flush()
        onUsePlan(id)
        navigate('download')
    }

    const describe = (plan: DownloadProfile) => {
        const audio = plan.quality === 'audio'
        const format = audio ? plan.audioFormat : plan.videoContainer
        return [
            t(audio ? 'format.mode.audioOnly' : `quality.${plan.quality}`),
            format !== 'auto' && format !== 'default' && format.toUpperCase(),
            plan.writeSubtitles && t('profile.withSubtitles'),
        ].filter(Boolean).join(' · ')
    }

    return (
        <PageLayout title={t('nav.plans')} className="max-w-[1056px]" actions={(
            <Button variant="outline" onClick={() => add(t('profile.defaultName'))}><Plus className="size-4" aria-hidden="true" />{t('profile.new')}</Button>
        )}>
            <section aria-labelledby="plans-intro" className="mb-4 rounded-xl border bg-card px-4.5 py-4">
                <h2 id="plans-intro" className="text-[15px] font-semibold">{t('profile.introTitle')}</h2>
                <p className="mt-0.5 text-[13px] text-muted-foreground">{t('profile.intro')}</p>
                <p className="mb-2 mt-3.5 text-sm font-medium">{t('profile.templates')}</p>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    {TEMPLATES.map(template => (
                        <button key={template.id} type="button" onClick={() => addTemplate(template)}
                            className="rounded-lg border border-input px-3.5 py-2.5 text-left transition-colors hover:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
                            <span className="block text-sm font-semibold">{t(`profile.template.${template.id}`)}</span>
                            <span className="block text-[13px] text-muted-foreground">{t(`profile.template.${template.id}Hint`)}</span>
                        </button>
                    ))}
                </div>
            </section>
            {error && <p role="alert" className="mb-4 rounded-lg bg-destructive/8 px-3.5 py-2.5 text-sm text-destructive [overflow-wrap:anywhere]">{t('settings.saveFailed')} · {error}</p>}
            {!selected ? <p className="py-8 text-center text-sm text-muted-foreground">{t('profile.empty')}</p> : (
                <div className="grid items-start gap-4 md:grid-cols-[250px_minmax(0,1fr)]">
                    <section aria-label={t('nav.plans')} className="overflow-hidden rounded-xl border bg-card">
                        <ul className="divide-y">
                            {plans.map(plan => (
                                <li key={plan.id}>
                                    <button type="button" aria-current={plan.id === selectedId || undefined} onClick={() => setSelectedId(plan.id)}
                                        className="block w-full px-3.5 py-2.5 text-left transition-colors hover:bg-accent focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-[current=true]:bg-accent">
                                        <span className="block truncate text-sm font-semibold">{plan.name}</span>
                                        <span className="block truncate text-[13px] text-muted-foreground">{describe(plan)}</span>
                                        {plan.autoApply && <span className="block truncate text-[13px] text-muted-foreground">{t(`profile.auto.${plan.autoApply}`)}</span>}
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </section>
                    <div className="min-w-0">
                        <PlanEditor key={selected.id} plan={selected} plans={plans} settings={currentSettings} hasFixedDir={hasFixedDir}
                            onChange={plan => commit(saveToList(plans, plan))} />
                        <div className="mt-4 flex flex-wrap gap-2">
                            <Button onClick={() => void useForDownload(selected.id)}>{t('profile.useForDownload')}</Button>
                            <Button variant="outline" onClick={() => {
                                const {id: _, name, ...values} = selected
                                add(name, {...values, autoApply: ''})
                            }}>{t('profile.duplicate')}</Button>
                            <Button variant="ghost" className="text-destructive hover:text-destructive" onClick={() => setDeleting(true)}>{t('profile.delete')}</Button>
                        </div>
                    </div>
                    <ConfirmDialog open={deleting} onOpenChange={setDeleting} onConfirm={remove} confirmLabel={t('profile.delete')}
                        title={t('profile.deleteConfirmTitle', {name: selected.name})} description={t('profile.deleteConfirmDescription')} />
                </div>
            )}
        </PageLayout>
    )
}
