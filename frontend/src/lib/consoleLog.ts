export type ConsoleLevel = 'info' | 'success' | 'warning' | 'error' | 'command' | 'progress'

export interface ConsoleLogEntry {
    id: number
    time: string
    source: string
    text: string
    level: ConsoleLevel
    taskId?: string
}

const MAX_ENTRIES = 200
let nextId = 0

function getLevel(text: string): ConsoleLevel {
    if (/^exec: /.test(text)) return 'command'
    // Links can contain any word, so they must not decide the level.
    const words = text.replace(/https?:\/\/\S+/g, '').toLowerCase()
    if (/^(failed|error):/.test(words)) return 'error'
    if (/^warning:|falling back|fallback failed|probe failed|with warnings/.test(words)) return 'warning'
    if (/\berror:|\bfailed\b|\bnot found\b|could not/.test(words)) return 'error'
    if (/^[\d.]+% of/.test(words)) return 'progress'
    if (/\binstalled\b|up to date|found via|already been downloaded/.test(words)) return 'success'
    return 'info'
}

export function createLogEntry(message: string): ConsoleLogEntry {
    // Lines from a download start with the task ID.
    const task = /^\[([0-9a-f]{8}-[0-9a-f-]{27})\] ([\s\S]*)$/.exec(message)
    const taskId = task?.[1]
    const line = (task ? task[2] : message).replace(/\n\s*\n/g, '\n')
    // "[Merger] text" and "yt-dlp: text" name the part that wrote the line.
    const match = /^\[([^\]\s]+)\]\s*([\s\S]*)$/.exec(line) ?? /^(yt-dlp): ([\s\S]*)$/.exec(line)
    const text = match ? match[2] : line
    const level = getLevel(text)
    return {
        id: nextId++,
        time: new Date().toLocaleTimeString('en-GB'),
        source: match?.[1] ?? '',
        text: level === 'command' ? text.replace(/^exec: /, '') : text,
        level,
        taskId,
    }
}

// A running download reports progress many times a second, so its latest line replaces the one before.
export function appendLogEntry(entries: ConsoleLogEntry[], entry: ConsoleLogEntry): ConsoleLogEntry[] {
    if (entry.level === 'progress') {
        const previous = entries.findLastIndex(item => item.taskId === entry.taskId)
        if (previous >= 0 && entries[previous].level === 'progress') {
            return entries.map((item, index) => index === previous ? {...entry, id: item.id} : item)
        }
    }
    return [...entries, entry].slice(-MAX_ENTRIES)
}

export function formatLogEntry({time, source, text, level}: ConsoleLogEntry): string {
    return [time, source && `[${source}]`, level === 'command' ? `exec: ${text}` : text].filter(Boolean).join(' ')
}
