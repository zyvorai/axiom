import "@/styles/charts.css";

/*
 * Inline scenes in the app palette (currentColor for structure, --blue-btn for the accent,
 * --green for "all good"). Decorative: aria-hidden, the text next to them carries the meaning.
 * Static - no animation.
 */
const frame = (children) => (
    <svg className="cg-scene" viewBox="0 0 240 150" aria-hidden="true" focusable="false" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {children}
    </svg>
);

/** Getting started: a launch pad over three nodes. */
export function SceneLaunch() {
    return frame(
        <>
            <rect className="s" x="22" y="108" width="52" height="26" rx="8" />
            <rect className="s" x="94" y="108" width="52" height="26" rx="8" />
            <rect className="s" x="166" y="108" width="52" height="26" rx="8" />
            <path d="M48 108V92h72M120 92V80M192 108V92h-72" className="s" fill="none" />
            <g className="a">
                <path d="M120 22c14 12 18 30 12 50h-24c-6-20-2-38 12-50z" fill="var(--bg-2)" />
                <circle cx="120" cy="46" r="6" />
                <path d="M108 66l-10 12 12-2M132 66l10 12-12-2" />
            </g>
            <circle className="f" cx="48" cy="121" r="3.5" />
            <circle className="f" cx="120" cy="121" r="3.5" />
            <circle className="f" cx="192" cy="121" r="3.5" />
            <path d="M44 38l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM196 30l1.5 4.5 4.5 1.5-4.5 1.5-1.5 4.5-1.5-4.5-4.5-1.5 4.5-1.5z" className="a" />
        </>
    );
}

/** Nothing firing: a calm shield with a check. */
export function SceneAllClear() {
    return frame(
        <>
            <path className="s" d="M120 18l50 18v36c0 30-20 48-50 60-30-12-50-30-50-60V36z" />
            <path className="g" d="M98 76l16 16 30-34" strokeWidth="4" />
            <path className="a" d="M36 44h14M30 60h10M200 52h14M206 68h10" />
        </>
    );
}

/** No history yet: empty axes with a dashed placeholder line. */
export function SceneNoData() {
    return frame(
        <>
            <path className="s" d="M36 24v100h170" fill="none" />
            <path d="M36 100h170M36 76h170M36 52h170" stroke="currentColor" opacity=".25" strokeDasharray="2 6" />
            <path className="a" d="M50 104c24-14 34 6 58-12s36-6 56-26 30-4 38-8" strokeDasharray="6 8" />
            <circle className="f" cx="202" cy="58" r="4" />
        </>
    );
}

/** Quiet timeline: a clock face over a flat lane. */
export function SceneQuiet() {
    return frame(
        <>
            <circle className="s" cx="120" cy="58" r="34" />
            <path className="a" d="M120 38v20l14 9" strokeWidth="3" />
            <path className="s" d="M36 120h168" fill="none" />
            <circle className="f" cx="64" cy="120" r="4" />
            <circle className="f" cx="176" cy="120" r="4" />
        </>
    );
}
