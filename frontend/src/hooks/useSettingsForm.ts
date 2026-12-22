import {useEffect, useState} from 'react'
import type {Settings} from '../types'
import type {SettingsController} from './useSettingsController'

/**
 * Holds the settings while a page edits them. The backend can rewrite a saved value,
 * such as a relative folder, and that must not change the text while it is being typed.
 */
export function useSettingsForm({currentSettings, theme, lang, changeSettings, flushSettings}: SettingsController) {
    const [form, setForm] = useState(currentSettings)

    useEffect(() => {
        if (currentSettings) setForm(current => current ?? currentSettings)
    }, [currentSettings])
    useEffect(() => () => { void flushSettings() }, [flushSettings])

    const change = (patch: Partial<Settings>) => {
        setForm(current => current && {...current, ...patch})
        changeSettings(patch)
    }

    return {form: form && {...form, theme, language: lang}, change, replace: setForm}
}
