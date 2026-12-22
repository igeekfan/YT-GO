export interface NoteLine {
    kind: 'heading' | 'item' | 'text'
    text: string
    /** How deep a list item is nested. */
    depth: number
}

const languageHeading = /^#{1,6}\s*(中文|English)/

/** Release notes are written in Chinese and English, one after the other. This keeps the part for the reader. */
function notesFor(markdown: string, lang: string): string[] {
    const lines = markdown.replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/)
    const wanted = lang.startsWith('zh') ? '中文' : 'English'
    const start = lines.findIndex(line => languageHeading.exec(line)?.[1] === wanted)
    if (start < 0) return lines
    const end = lines.findIndex((line, index) => index > start && languageHeading.test(line))
    return lines.slice(start + 1, end < 0 ? undefined : end)
}

function plainText(text: string): string {
    return text
        .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/\*\*|__|`/g, '')
        .trim()
}

/** Turns the Markdown of a GitHub release into lines of plain text. */
export function parseReleaseNotes(markdown: string, lang: string): NoteLine[] {
    return notesFor(markdown, lang).flatMap((line): NoteLine[] => {
        if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) return []
        const heading = /^#{1,6}\s+(.*)/.exec(line)
        const item = /^(\s*)(?:[-*+]|\d+\.)\s+(.*)/.exec(line)
        const text = plainText(heading?.[1] ?? item?.[2] ?? line)
        if (!text) return []
        return [{kind: heading ? 'heading' : item ? 'item' : 'text', text, depth: item ? Math.min(Math.floor(item[1].length / 2), 3) : 0}]
    })
}

export function compareVersions(a: string, b: string): number {
    const left = a.split('.').map(Number)
    const right = b.split('.').map(Number)
    for (let i = 0; i < Math.max(left.length, right.length); i++) {
        const difference = (left[i] || 0) - (right[i] || 0)
        if (difference) return difference
    }
    return 0
}
