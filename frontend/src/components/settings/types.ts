import type {Settings} from '../../types'

export interface SettingsSectionProps {
    settings: Settings
    onChange: (patch: Partial<Settings>) => void
}
