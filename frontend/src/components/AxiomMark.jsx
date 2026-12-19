// The Axiom product mark: a blue gradient tile with a white "A" (two legs and a crossbar).
// Colours come from tokens; public/favicon.svg is the same drawing with literal colours
// because it is loaded outside the app's CSS.
export default function AxiomMark({ size = 36, className = "", idPrefix = "axiom-mark" }) {
    const grad = `${idPrefix}-bg`;
    return (
        <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 64 64"
            width={size}
            height={size}
            className={className}
            role="img"
            aria-label="Axiom"
        >
            <defs>
                <linearGradient id={grad} x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
                    <stop offset="0" stopColor="var(--accent-cyan)" />
                    <stop offset="1" stopColor="var(--apple-blue)" />
                </linearGradient>
            </defs>
            <rect width="64" height="64" rx="15" fill={`url(#${grad})`} />
            <path d="M17.5 47 32 17l14.5 30" fill="none" stroke="var(--on-accent)" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M24 37.5h16" fill="none" stroke="var(--on-accent)" strokeWidth="5" strokeLinecap="round" />
        </svg>
    );
}
