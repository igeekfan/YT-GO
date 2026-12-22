import {createContext, useContext, useState, useCallback, useEffect, ReactNode} from 'react'
import zhCN from './zh-CN'
import enUS from './en-US'
import {SetLang} from '../lib/backend'

// Every language picker is built from this list.
export const LANGUAGES = [
    {code: 'zh-CN', label: '中文'},
    {code: 'en-US', label: 'English'},
] as const

export type Lang = (typeof LANGUAGES)[number]['code']

const translations: Record<Lang, Record<string, string>> = {
    'zh-CN': zhCN,
    'en-US': enUS,
}

const STORAGE_KEY_LANG = 'YT-GOto-lang'

function detectSystemLang(): Lang {
    if (typeof navigator === 'undefined') return 'en-US'

    const locale = [navigator.language, ...(navigator.languages || [])]
        .find(value => value.trim().length > 0)
        ?.toLowerCase()

    const base = locale?.split('-')[0]
    return LANGUAGES.find(({code}) => code.split('-')[0] === base)?.code ?? 'en-US'
}

function loadLang(): Lang {
    const stored = localStorage.getItem(STORAGE_KEY_LANG)
    return LANGUAGES.find(language => language.code === stored)?.code ?? detectSystemLang()
}

interface I18nContextValue {
    t: (key: string, params?: Record<string, string | number>) => string
    lang: Lang
    setLang: (lang: Lang) => void
}

const I18nContext = createContext<I18nContextValue>({
    t: (key) => key,
    lang: 'en-US',
    setLang: () => {},
})

export function I18nProvider({children}: {children: ReactNode}) {
    const [lang, setLangState] = useState<Lang>(loadLang)

    // Screen readers and the browser's choice of Chinese or Japanese glyphs depend on this.
    useEffect(() => {
        document.documentElement.lang = lang
    }, [lang])

    const setLang = useCallback((l: Lang) => {
        setLangState(l)
        localStorage.setItem(STORAGE_KEY_LANG, l)
        SetLang(l).catch(console.error)
    }, [])

    const t = useCallback((key: string, params?: Record<string, string | number>) => {
        let text = translations[lang]?.[key] || translations['en-US'][key] || key
        if (params) {
            for (const [k, v] of Object.entries(params)) {
                text = text.replace(`{${k}}`, String(v))
            }
        }
        return text
    }, [lang])

    return (
        <I18nContext.Provider value={{t, lang, setLang}}>
            {children}
        </I18nContext.Provider>
    )
}

export function useI18n() {
    return useContext(I18nContext)
}
