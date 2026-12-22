import {useCallback, useRef, useState} from 'react'
import {toast} from 'sonner'
import {GetFormats, GetPlaylistInfo, GetVideoInfo, ReviewDownloadURLs, StartDownload} from '../lib/backend'
import {useI18n} from '../i18n/context'
import {getErrorMessage, toastError} from '../lib/errorMessage'
import {
    buildDownloadOptions,
    formatOptionLabel,
    FormatMode,
    getDownloadDefaults,
    isSingleDownloadLink,
    parseResolutionHeight,
    resolveDownloadQuality,
    sortFormats,
} from '../lib/downloadComposer'
import {createDownloadProfile, createUniqueName, DOWNLOAD_QUALITIES} from '../lib/downloadProfiles'
import {detectLinkKind, getSingleLink, type LinkKind} from '../lib/linkKind'
import {getYouTubeCollectionKind, isUnavailableVideo} from '../lib/youtubeCollection'
import type {
    DownloadProfile, DownloadProfiles, DownloadURLReview, FormatInfo, PlaylistInfo, Settings, VideoInfo,
} from '../types'

interface MediaDownloadOptions {
    settings: Settings | null
    profiles: DownloadProfiles
    onSaveProfiles: (update: (current: DownloadProfiles) => DownloadProfiles) => Promise<void>
    hasFixedDir: boolean
}

type DownloadDefaults = ReturnType<typeof getDownloadDefaults>
type TaskOverrides = Partial<Omit<DownloadDefaults, 'options'>> & {options?: Partial<DownloadDefaults['options']>}

interface MediaFailure {
    id: number
    titleKey: string
    message: string
}

/** The plan of one listed link, and the quality when it differs from the plan. */
interface ItemChoice {
    planId: string
    quality?: string
}

export interface MediaItem {
    index: number
    url: string
    title: string
    duration: number
    status: 'ready' | 'downloaded' | 'invalid' | 'duplicate' | 'queued' | 'error'
    error: string
    selectable: boolean
    selected: boolean
    plan?: DownloadProfile
    quality: string
    video?: PlaylistInfo['videos'][number]
}

/** Returns the value that all entries share, or undefined when they differ. */
function getShared<Value>(values: Value[]): Value | undefined {
    return values.every(value => value === values[0]) ? values[0] : undefined
}

function shouldTryPlaylistFallback(error: unknown): boolean {
    const message = String((error as any)?.message || error || '').toLowerCase()
    if (!message) return true
    const nonFallbackSignals = [
        'js runtime', 'deno', 'node.js', 'sign in to confirm', 'not a bot',
        'dpapi', 'cookies', 'storyboard', 'rejected the current access',
        'requires valid login cookies', 'wechat channels', 'yuanbao',
        'weixin.qq.com', 'channels.weixin.qq.com',
        '请安装', '拒绝了当前访问', '需要有效的登录 cookies',
        '视频号', '元宝',
    ]
    return !nonFallbackSignals.some(signal => message.includes(signal))
}

export function useMediaDownload({settings, profiles, onSaveProfiles, hasFixedDir}: MediaDownloadOptions) {
    const {t} = useI18n()
    const [url, setUrl] = useState('')
    const [resolvedUrl, setResolvedUrl] = useState('')
    const [videoInfo, setVideoInfo] = useState<VideoInfo | null>(null)
    const [playlistInfo, setPlaylistInfo] = useState<PlaylistInfo | null>(null)
    const [formatInfo, setFormatInfo] = useState<FormatInfo | null>(null)
    const [formatMode, setFormatMode] = useState<FormatMode>('single')
    const [selectedFormat, setSelectedFormat] = useState('')
    const [selectedVideoFormat, setSelectedVideoFormat] = useState('')
    const [selectedAudioFormat, setSelectedAudioFormat] = useState('')
    const [isGettingFormats, setIsGettingFormats] = useState(false)
    const [formatExpanded, setFormatExpanded] = useState(false)
    const [linkReviews, setLinkReviews] = useState<DownloadURLReview[] | null>(null)
    const [selectedItems, setSelectedItems] = useState<ReadonlySet<number>>(new Set())
    const [itemChoices, setItemChoices] = useState<Record<number, ItemChoice>>({})
    const [itemResults, setItemResults] = useState<Partial<Record<number, {status: 'queued' | 'error'; error: string}>>>({})
    // The choice for the current link. Null follows the kind of link, then the remembered plan. An empty ID means no plan.
    const [chosenPlanId, setChosenPlanId] = useState<string | null>(null)
    const [isGettingInfo, setIsGettingInfo] = useState(false)
    const [isStarting, setIsStarting] = useState(false)
    const [taskOverrides, setTaskOverrides] = useState<TaskOverrides>({})
    const [selectedSubtitleLangs, setSelectedSubtitleLangs] = useState<Set<string>>(new Set())
    const [subtitleSearch, setSubtitleSearch] = useState('')
    const [failure, setFailure] = useState<MediaFailure | null>(null)
    const failureIdRef = useRef(0)
    const infoRequestRef = useRef(0)
    const startingRef = useRef(false)

    const plans = profiles.items ?? []
    const requestedUrl = getSingleLink(url)
    const linkKind: LinkKind | null = playlistInfo ? 'collection' : detectLinkKind(url)
    const isList = !!(playlistInfo || linkReviews)
    const findPlan = (id: string | undefined) => plans.find(plan => plan.id === id)
    const basePlan = chosenPlanId === null
        ? plans.find(plan => plan.autoApply && plan.autoApply === linkKind) ?? findPlan(profiles.selectedId)
        : findPlan(chosenPlanId)

    const getItemChoice = (index: number) => {
        const choice = itemChoices[index]
        const plan = choice ? findPlan(choice.planId) : basePlan
        return {plan, quality: choice?.quality ?? getDownloadDefaults(settings, plan).quality}
    }

    const getItems = (): MediaItem[] => {
        if (playlistInfo) {
            const downloaded = new Set(playlistInfo.downloadedIds)
            return playlistInfo.videos.map((video, index) => ({
                index, url: video.url, title: video.title || video.url || video.id, duration: video.duration, video,
                status: itemResults[index]?.status ?? (!video.url ? 'invalid' : downloaded.has(video.id) ? 'downloaded' : 'ready'),
                error: itemResults[index]?.error ?? '',
                selectable: !!video.url && itemResults[index]?.status !== 'queued',
                selected: selectedItems.has(index),
                ...getItemChoice(index),
            }))
        }
        return (linkReviews ?? []).map((review, index) => {
            const status = itemResults[index]?.status ?? (review.status === 'valid' ? 'ready' : review.status as 'invalid' | 'duplicate')
            return {
                index, url: review.url, title: review.url, duration: 0, status,
                error: itemResults[index]?.error ?? review.error,
                selectable: status === 'ready' || status === 'error',
                selected: selectedItems.has(index),
                ...getItemChoice(index),
            }
        })
    }

    const items = getItems()
    const pickedItems = items.filter(item => item.selected && item.selectable)
    // The options describe the ticked rows, so a value is empty while those rows differ.
    const hasMixedPlans = isList && pickedItems.length > 0 && getShared(pickedItems.map(item => item.plan?.id)) === undefined
        && pickedItems.some(item => item.plan)
    const activePlan = !isList || pickedItems.length === 0 ? basePlan : hasMixedPlans ? undefined : pickedItems[0].plan

    const getTask = (plan: DownloadProfile | undefined, quality?: string) => {
        const defaults = getDownloadDefaults(settings, plan)
        return {
            ...defaults, ...taskOverrides,
            defaultFilename: defaults.filenameTemplate,
            quality: quality ?? taskOverrides.quality ?? defaults.quality,
            options: {...defaults.options, ...taskOverrides.options},
        }
    }
    const getOutputDir = (task: DownloadDefaults) => (hasFixedDir ? settings?.outputDir : task.outputDir)?.trim() || ''

    const task = getTask(activePlan, isList && pickedItems.length > 0 ? getShared(pickedItems.map(item => item.quality)) ?? '' : undefined)
    if (hasMixedPlans && taskOverrides.outputDir === undefined) task.outputDir = ''
    const outputDir = getOutputDir(task)
    const hasDirectory = hasFixedDir || (hasMixedPlans
        ? pickedItems.every(item => getOutputDir(getTask(item.plan)))
        : !!outputDir)
    const canQuickDownload = linkKind === 'single' && isSingleDownloadLink(requestedUrl)

    const reportFailure = (titleKey: string, error: unknown) => {
        setFailure({id: ++failureIdRef.current, titleKey, message: getErrorMessage(error)})
    }

    const resetResolvedMedia = useCallback(() => {
        setFailure(null)
        setResolvedUrl('')
        setIsGettingInfo(false)
        setIsGettingFormats(false)
        setLinkReviews(null)
        setItemChoices({})
        setItemResults({})
        setVideoInfo(null)
        setPlaylistInfo(null)
        setFormatInfo(null)
        setFormatMode('single')
        setSelectedFormat('')
        setSelectedVideoFormat('')
        setSelectedAudioFormat('')
        setSelectedItems(new Set())
        setSelectedSubtitleLangs(new Set())
        setSubtitleSearch('')
        setFormatExpanded(false)
    }, [])

    const handleURLChange = useCallback((nextUrl: string) => {
        infoRequestRef.current++
        setUrl(nextUrl)
        setTaskOverrides({})
        resetResolvedMedia()
    }, [resetResolvedMedia])

    const clearInput = useCallback(() => {
        handleURLChange('')
        setChosenPlanId(null)
    }, [handleURLChange])

    const videoOnlyFormats = formatInfo?.formats.filter(format => format.hasVideo && !format.hasAudio) || []
    const audioOnlyFormats = formatInfo?.formats.filter(format => format.hasAudio && !format.hasVideo) || []
    const combineVideoFormats = videoOnlyFormats.sort((a, b) => {
        const heightDifference = parseResolutionHeight(b.resolution || '') - parseResolutionHeight(a.resolution || '')
        return heightDifference || (b.filesize || 0) - (a.filesize || 0)
    })
    const combineAudioFormats = audioOnlyFormats.sort((a, b) => (b.tbr || b.filesize || 0) - (a.tbr || a.filesize || 0))
    const hasSeparateTrackFormats = videoOnlyFormats.length > 0 && audioOnlyFormats.length > 0
    const hasAvailableSubtitles = (videoInfo?.subtitles?.length || 0) > 0
    const isWechatChannelsVideo = videoInfo?.platform === 'WeChat Channels'
    // Looking up the video of such a link leaves its playlist out.
    const hasPlaylistToOpen = !!videoInfo && getYouTubeCollectionKind(requestedUrl) === 'video-with-playlist'

    const getFormatOptionLabel = (format: FormatInfo['formats'][number]) => {
        if (format.formatId === 'wechat:origin') return t('format.wechatOriginal')
        if (format.formatId === 'wechat:preview') return t('format.wechatPreview')
        return formatOptionLabel(format)
    }

    const getCustomFormatLabel = () => {
        const labels = [selectedFormat, selectedVideoFormat, selectedAudioFormat].flatMap(formatId => {
            const format = formatId && formatInfo?.formats.find(item => item.formatId === formatId)
            return format ? [getFormatOptionLabel(format)] : []
        })
        if (labels.length > 0) return labels.join(' + ')
        if (formatMode === 'audio-only') return t('format.mode.audioOnly')
        if (formatMode === 'video-only') return t('format.mode.videoOnly')
        return ''
    }

    const selectFormatMode = (mode: FormatMode) => {
        setFormatMode(mode)
        setSelectedFormat(''); setSelectedVideoFormat(''); setSelectedAudioFormat('')
    }

    const selectBestQuality = () => {
        if (!formatInfo) return
        const declaredBest = formatInfo.formats.find(format => format.formatId === 'wechat:best')
            || formatInfo.formats.find(format => format.formatId === 'wechat:origin')
        if (declaredBest) {
            setFormatMode('single'); setSelectedFormat(declaredBest.formatId)
            setSelectedVideoFormat(''); setSelectedAudioFormat(''); return
        }
        const combined = sortFormats(formatInfo.formats.filter(format => format.hasVideo && format.hasAudio))
        if (combined.length > 0) {
            setFormatMode('single'); setSelectedFormat(combined[0].formatId)
            setSelectedVideoFormat(''); setSelectedAudioFormat(''); return
        }
        if (videoOnlyFormats.length > 0 || audioOnlyFormats.length > 0) {
            setFormatMode('combine'); setSelectedFormat('')
            setSelectedVideoFormat(videoOnlyFormats[0]?.formatId || '')
            setSelectedAudioFormat(audioOnlyFormats[0]?.formatId || '')
        }
    }

    const loadPlaylist = async (requestId: number) => {
        const playlist = await GetPlaylistInfo(requestedUrl)
        if (requestId !== infoRequestRef.current) return true
        if (!playlist?.count) return false
        setVideoInfo(null)
        setFormatInfo(null)
        setPlaylistInfo(playlist)
        setResolvedUrl(requestedUrl)
        setSelectedItems(new Set(playlist.videos.flatMap((video, index) => video.url && !isUnavailableVideo(video.title) ? [index] : [])))
        return true
    }

    const reviewLinks = async (requestId: number) => {
        const reviews = await ReviewDownloadURLs(url)
        if (requestId !== infoRequestRef.current) return
        setLinkReviews(reviews)
        setSelectedItems(new Set(reviews.flatMap((review, index) => review.status === 'valid' ? [index] : [])))
    }

    const getInfo = async () => {
        if (!requestedUrl || !linkKind) return
        const requestId = ++infoRequestRef.current
        resetResolvedMedia()
        setIsGettingInfo(true)

        try {
            if (linkKind === 'batch') {
                await reviewLinks(requestId)
                return
            }
            if (linkKind === 'collection') {
                if (!await loadPlaylist(requestId)) toast.error(t('playlist.getFail'))
                return
            }
            const info = await GetVideoInfo(requestedUrl)
            if (requestId !== infoRequestRef.current) return
            setVideoInfo(info)
            setResolvedUrl(requestedUrl)
            setIsGettingFormats(true)
            try {
                const formats = await GetFormats(requestedUrl)
                if (requestId === infoRequestRef.current) setFormatInfo(formats)
            } catch {
            } finally {
                if (requestId === infoRequestRef.current) setIsGettingFormats(false)
            }
        } catch (error) {
            if (requestId !== infoRequestRef.current) return
            if (linkKind !== 'single' || !shouldTryPlaylistFallback(error)) {
                reportFailure(linkKind === 'batch' ? 'batch.reviewFailed' : 'toast.getInfoFail', error)
                return
            }
            try {
                if (!await loadPlaylist(requestId)) reportFailure('toast.getInfoFail', error)
            } catch {
                if (requestId === infoRequestRef.current) reportFailure('toast.getInfoFail', error)
            }
        } finally {
            if (requestId === infoRequestRef.current) setIsGettingInfo(false)
        }
    }

    const openPlaylist = async () => {
        const requestId = ++infoRequestRef.current
        setFailure(null)
        setIsGettingInfo(true)
        try {
            if (!await loadPlaylist(requestId)) toast.error(t('playlist.getFail'))
        } catch (error) {
            if (requestId === infoRequestRef.current) reportFailure('playlist.getFail', error)
        } finally {
            if (requestId === infoRequestRef.current) {
                setIsGettingInfo(false)
                setIsGettingFormats(false)
            }
        }
    }

    const getFormats = async () => {
        if (!requestedUrl || requestedUrl !== resolvedUrl) return
        const requestId = infoRequestRef.current
        setFailure(null); setIsGettingFormats(true); setFormatExpanded(true)
        try {
            const info = await GetFormats(requestedUrl)
            if (requestId === infoRequestRef.current) {
                setFormatInfo(info); setSelectedFormat(''); setSelectedVideoFormat(''); setSelectedAudioFormat('')
            }
        } catch (error) {
            if (requestId === infoRequestRef.current) {
                reportFailure('toast.getFormatsFail', error)
            }
        } finally {
            if (requestId === infoRequestRef.current) setIsGettingFormats(false)
        }
    }

    const setTaskOption = <Key extends keyof TaskOverrides>(key: Key, value: TaskOverrides[Key]) => {
        setTaskOverrides(current => ({...current, [key]: value}))
    }

    const setDownloadOption = (key: keyof DownloadDefaults['options'], value: boolean) => {
        setTaskOverrides(current => ({...current, options: {...current.options, [key]: value}}))
    }

    const buildRequestOptions = (task: ReturnType<typeof getTask>, info: VideoInfo | null, singleItem?: boolean) => buildDownloadOptions({
        videoInfo: info,
        selectedSubtitleLangs,
        subtitleLangs: task.subtitleLangs.trim() || (taskOverrides.subtitleLangs === undefined ? '' : 'all,-live_chat'),
        options: {
            ...task.options,
            filenameTemplate: task.filenameTemplate.trim() || task.defaultFilename.trim() || undefined,
            videoContainer: task.videoContainer,
            audioFormat: task.audioFormat,
            singleItem,
        },
    })

    const resolveQuality = () => resolveDownloadQuality({
        formatMode,
        selectedFormat,
        selectedVideoFormat,
        selectedAudioFormat,
        formatInfo,
        quality: task.quality,
    })

    const chooseForPicked = (choose: (current: ItemChoice) => ItemChoice) => {
        setItemChoices(current => {
            const next = {...current}
            for (const {index, plan} of pickedItems) next[index] = choose(next[index] ?? {planId: plan?.id ?? ''})
            return next
        })
    }

    const setQuality = (quality: string) => {
        if (isList) chooseForPicked(choice => ({...choice, quality}))
        else setTaskOption('quality', quality)
    }

    const choosePlan = (planId: string) => {
        if (!isList) {
            applyPlan(planId)
            return
        }
        chooseForPicked(() => ({planId}))
        // A choice for only some of the rows says nothing about the next download.
        if (pickedItems.length === items.filter(item => item.selectable).length) rememberPlan(planId)
    }

    const rememberPlan = (planId: string) => {
        if (planId === profiles.selectedId) return
        onSaveProfiles(current => ({...current, selectedId: planId}))
            .catch(error => toastError(t('settings.saveFailed'), error))
    }

    /** Selects a plan for everything in the input, or for the next link when it is empty. */
    const applyPlan = (planId: string) => {
        setChosenPlanId(planId)
        rememberPlan(planId)
        setItemChoices({})
        resetTaskOptions()
        selectFormatMode('single')
    }

    const savePlan = async () => {
        if (!settings) return
        const plan: DownloadProfile = {
            ...createDownloadProfile(settings),
            ...task.options,
            name: createUniqueName(plans, t('profile.defaultName')),
            quality: DOWNLOAD_QUALITIES.find(quality => quality === task.quality) ?? 'best',
            // An empty folder keeps following the app setting.
            outputDir: hasFixedDir || outputDir === settings.outputDir ? '' : outputDir,
            filenameTemplate: task.filenameTemplate.trim(),
            videoContainer: task.videoContainer || createDownloadProfile(settings).videoContainer,
            audioFormat: task.audioFormat || createDownloadProfile(settings).audioFormat,
            subtitleLangs: task.subtitleLangs.trim(),
        }
        try {
            await onSaveProfiles(current => ({...current, items: [...current.items ?? [], plan]}))
            choosePlan(plan.id)
            toast.success(t('profile.savedAs', {name: plan.name}))
        } catch (error) {
            toastError(t('settings.saveFailed'), error)
        }
    }

    const startSingleDownload = async (quick: boolean) => {
        const requestId = infoRequestRef.current
        if (!requestedUrl || startingRef.current) return
        if (quick && !canQuickDownload) { toast.error(t('download.invalidLink')); return }
        if (!quick && requestedUrl !== resolvedUrl) { toast.error(t('url.getInfo')); return }
        if (!hasDirectory) { toast.error(t('download.noDir')); return }
        if (formatMode === 'combine' && !hasSeparateTrackFormats) {
            toast.error(t('format.combineUnavailable')); return
        }
        startingRef.current = true
        setFailure(null)
        setIsStarting(true)
        try {
            await StartDownload({
                url: requestedUrl, outputDir, quality: resolveQuality(),
                videoInfo: videoInfo ? {
                    url: videoInfo.url, id: videoInfo.id, title: videoInfo.title,
                    thumbnail: videoInfo.thumbnail, duration: videoInfo.duration,
                    uploader: videoInfo.uploader, platform: videoInfo.platform,
                } : undefined,
                options: buildRequestOptions(task, videoInfo, quick || undefined),
            })
            if (requestId === infoRequestRef.current) clearInput()
            toast.success(t('toast.downloadQueued'))
        } catch (error) {
            if (requestId === infoRequestRef.current) reportFailure('toast.downloadStartFail', error)
            else toastError(t('toast.downloadStartFail'), error)
        } finally {
            startingRef.current = false
            setIsStarting(false)
        }
    }

    const downloadPicked = async () => {
        if (startingRef.current || pickedItems.length === 0) return
        if (!hasDirectory) { toast.error(t('download.noDir')); return }
        const requestId = infoRequestRef.current
        startingRef.current = true
        setFailure(null)
        setIsStarting(true)
        let queued = 0
        let failed = 0
        try {
            for (const item of pickedItems) {
                const itemTask = getTask(item.plan, item.quality)
                try {
                    await StartDownload({
                        url: item.url, outputDir: getOutputDir(itemTask), quality: item.quality,
                        videoInfo: item.video && {
                            url: item.video.url, id: item.video.id, title: item.video.title,
                            thumbnail: item.video.thumbnail, duration: item.video.duration,
                            uploader: item.video.uploader, platform: item.video.platform,
                        },
                        options: buildRequestOptions(itemTask, null),
                    })
                    queued++
                    if (requestId === infoRequestRef.current) {
                        setItemResults(current => ({...current, [item.index]: {status: 'queued', error: ''}}))
                        setSelectedItems(current => new Set([...current].filter(index => index !== item.index)))
                    }
                } catch (error) {
                    failed++
                    if (requestId === infoRequestRef.current) {
                        setItemResults(current => ({...current, [item.index]: {status: 'error', error: getErrorMessage(error)}}))
                    }
                    // Videos of one playlist fail for the same reason, such as a full queue. Keep the rest ticked.
                    if (playlistInfo) {
                        if (requestId === infoRequestRef.current) reportFailure('toast.downloadStartFail', error)
                        else toastError(t('toast.downloadStartFail'), error)
                        break
                    }
                }
            }
        } finally {
            startingRef.current = false
            setIsStarting(false)
        }
        if (queued > 0) toast.success(t('toast.downloadQueuedCount', {count: queued}))
        if (failed === 0 && requestId === infoRequestRef.current) clearInput()
    }

    const resetTaskOptions = () => {
        setTaskOverrides({})
        setSelectedSubtitleLangs(new Set())
    }

    return {
        url, linkKind, handleURLChange, clearInput,
        failure, dismissFailure: () => setFailure(null),
        videoInfo, playlistInfo, formatInfo,
        isList, items, pickedItems, setSelectedItems,
        formatMode, selectFormatMode,
        selectedFormat, setSelectedFormat,
        selectedVideoFormat, setSelectedVideoFormat,
        selectedAudioFormat, setSelectedAudioFormat,
        isGettingFormats, formatExpanded, setFormatExpanded,
        isGettingInfo, isStarting, hasPlaylistToOpen, openPlaylist,
        plans, activePlan, hasMixedPlans, choosePlan, applyPlan, savePlan,
        task, outputDir, hasDirectory, setQuality, setTaskOption, setDownloadOption,
        canQuickDownload, resolveQuality, resetTaskOptions,
        hasTaskOverrides: Object.keys(taskOverrides).length > 0 || selectedSubtitleLangs.size > 0,
        selectedSubtitleLangs, setSelectedSubtitleLangs,
        subtitleSearch, setSubtitleSearch,
        combineVideoFormats, combineAudioFormats, hasSeparateTrackFormats,
        customFormatLabel: getCustomFormatLabel(),
        hasAvailableSubtitles, isWechatChannelsVideo,
        getFormatOptionLabel, selectBestQuality, getInfo, getFormats,
        download: () => isList ? downloadPicked() : startSingleDownload(false),
        quickDownload: () => startSingleDownload(true),
    }
}

export type MediaDownloadController = ReturnType<typeof useMediaDownload>
