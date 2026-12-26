// The Zyvor logo as used on zyvor.dev: a dark tile with a white Z and an orange
// dot. It identifies the parent brand, not the Axiom product, so its colours
// (--zyvor-mark-* in styles/tokens.css) do not follow the light/dark theme.
export default function ZyvorMark({ size = 36, className = "" }) {
    return (
        <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 112 112"
            width={size}
            height={size}
            className={className}
            role="img"
            aria-label="Zyvor"
        >
            <rect width="112" height="112" rx="25" style={{ fill: 'var(--zyvor-mark-tile)' }}/>
      <path d="M27 29h56v14L47 69h36v14H25V69l36-26H27z" style={{ fill: 'var(--zyvor-mark-glyph)' }}/>
      <rect x="77" y="22" width="15" height="15" rx="3" style={{ fill: 'var(--zyvor-mark-dot)' }}/>
        </svg>
    );
}
