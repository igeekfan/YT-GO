export async function copyText(text: string): Promise<void> {
    try {
        await navigator.clipboard.writeText(text)
        return
    } catch {
        // The clipboard API is missing when the web version is opened over plain HTTP.
    }
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const copied = document.execCommand('copy')
    textarea.remove()
    if (!copied) throw new Error('copy failed')
}
