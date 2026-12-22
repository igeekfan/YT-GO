import type {DownloadProfile, DownloadProfiles, Settings} from '../types'

export const DOWNLOAD_QUALITIES = ['best', '1080p', '720p', '480p', '360p', 'audio'] as const
export const VIDEO_CONTAINERS = [['mp4', 'MP4'], ['mkv', 'MKV'], ['webm', 'WebM']] as const
export const AUDIO_FORMATS = [['mp3', 'MP3'], ['m4a', 'M4A'], ['opus', 'Opus'], ['flac', 'FLAC'], ['wav', 'WAV']] as const
export const DEFAULT_FILENAME_TEMPLATE = '%(title)s.%(ext)s'
export const DATE_FILENAME_TEMPLATE = '%(upload_date)s_%(title)s.%(ext)s'
export const AUTO_APPLY_KINDS = ['single', 'collection', 'batch'] as const
export const EMPTY_DOWNLOAD_PROFILES: DownloadProfiles = {items: [], selectedId: ''}

export function createDownloadProfile(settings: Settings): DownloadProfile {
    const bytes = crypto.getRandomValues(new Uint8Array(16))
    return {
        id: Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join(''),
        name: '',
        quality: DOWNLOAD_QUALITIES.find(quality => quality === settings.quality) || 'best',
        outputDir: '',
        filenameTemplate: settings.filenameTemplate,
        videoContainer: VIDEO_CONTAINERS.find(([value]) => value === settings.mergeOutputFormat)?.[0] || 'auto',
        audioFormat: AUDIO_FORMATS.find(([value]) => value === settings.audioFormat)?.[0] || 'default',
        writeSubtitles: settings.writeSubtitles,
        subtitleLangs: settings.subtitleLangs,
        embedSubtitles: settings.embedSubtitles,
        embedChapters: settings.embedChapters,
        sponsorBlock: settings.sponsorBlock,
        saveThumbnail: settings.saveThumbnail,
        saveDescription: settings.saveDescription,
    }
}

/** Only one plan can answer for a kind of link, so the others give it up. */
export function saveToList(items: DownloadProfile[], profile: DownloadProfile): DownloadProfile[] {
    const others = items.map(item => item.autoApply && item.autoApply === profile.autoApply ? {...item, autoApply: ''} : item)
    return items.some(item => item.id === profile.id)
        ? others.map(item => item.id === profile.id ? profile : item)
        : [...others, profile]
}

export function isNameTaken(items: DownloadProfile[], name: string, ownId = ''): boolean {
    const key = name.trim().toLowerCase()
    return items.some(item => item.id !== ownId && item.name.toLowerCase() === key)
}

export function createUniqueName(items: DownloadProfile[], name: string): string {
    let candidate = name
    for (let number = 2; isNameTaken(items, candidate); number++) candidate = `${name} ${number}`
    return candidate
}
