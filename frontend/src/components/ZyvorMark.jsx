// zyvor.dev's actual brand mark: an orange gradient tile with a white Z
// stroke, matching the logo used on zyvor.dev itself. Deliberately a fixed
// brand orange rather than the app's own theme accent (--apple-blue) — this
// identifies the parent Zyvor brand, not the Axiom product, so it doesn't
// change with the light/dark theme toggle.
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
            <rect width="112" height="112" rx="25" fill="#0b0f19"/>
      <path d="M27 29h56v14L47 69h36v14H25V69l36-26H27z" fill="#fff"/>
      <rect x="77" y="22" width="15" height="15" rx="3" fill="#ff6a1a"/>
        </svg>
    );
}
