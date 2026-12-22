import type {LogLine} from '../../bindings/YT-GO/desktop/models'

export type ConsoleLevel = 'info' | 'success' | 'warning' | 'error' | 'command' | 'progress'

export interface ConsoleLogEntry {
    id: number
    time: string
    source: string
    text: string
    level: ConsoleLevel
    taskId?: string
}

const MAX_ENTRIES = 500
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

/** Lines of earlier days also show the date. */
function formatTime(date: Date): string {
    const time = date.toLocaleTimeString('en-GB')
    if (date.toDateString() === new Date().toDateString()) return time
    const pad = (value: number) => String(value).padStart(2, '0')
    return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${time.slice(0, 5)}`
}

export function createLogEntry(message: string, date = new Date()): ConsoleLogEntry {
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
        time: formatTime(date),
        source: match?.[1] ?? '',
        text: level === 'command' ? text.replace(/^exec: /, '') : text,
        level,
        taskId,
    }
}

/** Turns saved lines into entries. Only the app log needs the task in front of each line. */
export function restoreLogEntries(lines: LogLine[] | null | undefined, showTask = false): ConsoleLogEntry[] {
    return (lines ?? []).map(({taskId, time, line}) => createLogEntry(showTask && taskId ? `[${taskId}] ${line}` : line, new Date(time)))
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
