import {useState} from 'react'
import {setAuthToken, VerifyAuthToken} from '../lib/backend'
import AppLogo from './app/AppLogo'
import {useI18n} from '../i18n/context'
import {Button} from '@/components/ui/button'
import {Input} from '@/components/ui/input'

interface Props {
    onAuthenticated: () => void
}

export default function LoginPage({onAuthenticated}: Props) {
    const {t} = useI18n()
    const [token, setToken] = useState('')
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(false)

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!token.trim()) return
        setLoading(true)
        setError('')
        try {
            setAuthToken(token.trim())
            await VerifyAuthToken()
            onAuthenticated()
        } catch (error) {
            setAuthToken(null)
            setError((error as {status?: number})?.status === 401
                ? t('login.invalidToken')
                : t('login.connectionError'))
        } finally {
            setLoading(false)
        }
    }

    return (
        <main className="flex min-h-screen items-center justify-center bg-background px-4">
            <div className="w-full max-w-sm rounded-2xl border bg-card p-6">
                <AppLogo className="size-9" />
                <h1 className="mt-4 text-lg font-semibold">{t('login.title')}</h1>
                <form onSubmit={handleSubmit} className="mt-1 space-y-3">
                    <label htmlFor="login-token" className="block text-sm text-muted-foreground">{t('login.description')}</label>
                    <Input
                        id="login-token"
                        type="password"
                        value={token}
                        onChange={e => { setToken(e.target.value); setError('') }}
                        placeholder={t('login.tokenPlaceholder')}
                        aria-invalid={!!error}
                        autoFocus
                        disabled={loading}
                    />
                    {error && <p role="alert" className="text-[13px] text-destructive">{error}</p>}
                    <Button type="submit" className="w-full" disabled={loading || !token.trim()}>
                        {loading ? t('login.verifying') : t('login.submit')}
                    </Button>
                </form>
            </div>
        </main>
    )
}
