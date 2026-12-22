import {ExternalLink} from 'lucide-react'
import {useI18n} from '../../i18n/context'

const EXTENSION_URL = 'https://chromewebstore.google.com/detail/get-cookiestxt-locally/cclelndahbckbenkjhflpdbgdldlbecc'

export default function CookiesHowTo() {
    const {t} = useI18n()
    return (
        <ol className="list-decimal space-y-1.5 pl-5 text-sm">
            <li>
                {t('cookies.step1')}{' '}
                <a className="underline underline-offset-4 hover:no-underline" target="_blank" rel="noopener noreferrer" href={EXTENSION_URL}>
                    Get cookies.txt LOCALLY <ExternalLink className="inline size-3" aria-hidden="true" />
                </a>{' '}
                {t('cookies.step1Firefox')}
            </li>
            <li>{t('cookies.step2')}</li>
            <li>{t('cookies.step3')}</li>
            <li>{t('cookies.step4')}</li>
        </ol>
    )
}
