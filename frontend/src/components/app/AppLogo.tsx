export default function AppLogo({className}: {className?: string}) {
    return (
        <svg viewBox="0 0 26 26" className={className} aria-hidden="true">
            <rect width="26" height="26" rx="7" className="fill-brand" />
            <path d="M10 8.2v9.6l8-4.8z" className="fill-brand-foreground" />
        </svg>
    )
}
