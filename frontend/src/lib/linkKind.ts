import {getYouTubeCollectionKind} from './youtubeCollection'

export type LinkKind = 'single' | 'collection' | 'batch'

function getLines(input: string): string[] {
    return input.split(/\r\n?|\n/).map(line => line.trim()).filter(Boolean)
}

/** Text shared from an app can span several lines around one link, so join it back together. */
export function getSingleLink(input: string): string {
    return getLines(input).join(' ')
}

export function detectLinkKind(input: string): LinkKind | null {
    const lines = getLines(input)
    if (lines.length === 0) return null
    if (lines.length > 1 && lines.filter(line => /https?:\/\//i.test(line)).length !== 1) return 'batch'
    const collection = getYouTubeCollectionKind(getSingleLink(input))
    return collection === 'playlist' || collection === 'channel' ? 'collection' : 'single'
}
