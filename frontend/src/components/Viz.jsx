import { useId } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import "@/styles/surfaces.css";

const TONES = {
    green: "var(--accent-green)",
    amber: "var(--accent-amber)",
    orange: "var(--orange)",
    red: "var(--red)",
    blue: "var(--blue-btn)",
    teal: "var(--accent-cyan)",
    purple: "var(--accent-purple)",
    muted: "var(--ink-4)",
};
export const toneColor = (tone) => TONES[tone] || tone || TONES.blue;

/** Pick green / amber / red by how full something is (or how healthy, when `invert`). */
export function toneForPct(pct, invert = false) {
    const p = invert ? 100 - pct : pct;
    if (p >= 90) return "red";
    if (p >= 75) return "amber";
    return "green";
}

/**
 * Ring gauge. `value` / `max` drive the arc; `label` is the big centre text
 * (defaults to the percentage) and `caption` the small one under it. The
 * wrapper is role="img" with an accessible name from `ariaLabel`.
 */
export function RingGauge({ value = 0, max = 100, size = 64, stroke = 6, tone = "blue", label, caption, ariaLabel, className }) {
    const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
    const r = (size - stroke) / 2;
    const c = 2 * Math.PI * r;
    return (
        <span className={cn("ui-ring", className)} style={{ width: size, height: size, "--c": toneColor(tone) }} role="img" aria-label={ariaLabel}>
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" focusable="false">
                <circle className="ui-ring-track" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} />
                <circle
                    className="ui-ring-arc"
                    cx={size / 2}
                    cy={size / 2}
                    r={r}
                    fill="none"
                    strokeWidth={stroke}
                    strokeDasharray={c}
                    strokeDashoffset={c * (1 - pct / 100)}
                />
            </svg>
            <span className="ui-ring-label" aria-hidden="true">
                <b>{label ?? `${Math.round(pct)}%`}</b>
                {caption ? <small>{caption}</small> : null}
            </span>
        </span>
    );
}

/** Proportional status bar. segments: [{ key, label, value, tone }] (zero-value segments are hidden). */
export function StatusBar({ segments, legend = true, thin = false, ariaLabel, className }) {
    const { t } = useTranslation();
    const live = segments.filter((s) => s.value > 0);
    const total = live.reduce((n, s) => n + s.value, 0);
    return (
        <div className={className}>
            <div className={cn("ui-bar", thin && "thin")} role="img" aria-label={ariaLabel || t("pages:viz.breakdown")}>
                {live.map((s) => (
                    <i key={s.key} style={{ width: `${(s.value / total) * 100}%`, "--c": toneColor(s.tone) }} />
                ))}
            </div>
            {legend && (
                <div className="ui-legend">
                    {segments.map((s) => (
                        <span key={s.key}>
                            <i style={{ "--c": toneColor(s.tone) }} aria-hidden="true" />
                            {s.label} <b className="font-semibold text-ink">{s.value}</b>
                        </span>
                    ))}
                </div>
            )}
        </div>
    );
}

/** Single-value mini bar for table cells; `text` renders next to it. */
export function MiniBar({ value, max = 100, tone = "blue", text, ariaLabel }) {
    const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
    return (
        <span className="ui-cell-bar">
            <span className="ui-bar single thin" role="img" aria-label={ariaLabel}>
                <i style={{ width: `${pct}%`, "--c": toneColor(tone) }} />
            </span>
            {text !== undefined && <span>{text}</span>}
        </span>
    );
}

const ART = {
    list: (
        <>
            <rect className="ui-art-fill" x="22" y="18" width="104" height="72" rx="12" stroke="currentColor" strokeWidth="2" />
            <path d="M38 40h44M38 56h72M38 72h52" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
            <circle className="ui-art-float ui-art-accent" cx="118" cy="26" r="9" fill="none" stroke="currentColor" strokeWidth="2.4" />
        </>
    ),
    search: (
        <>
            <rect className="ui-art-fill" x="20" y="22" width="88" height="62" rx="12" stroke="currentColor" strokeWidth="2" />
            <path d="M36 44h40M36 60h26" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
            <g className="ui-art-float ui-art-accent">
                <circle cx="104" cy="66" r="17" fill="var(--bg-2)" stroke="currentColor" strokeWidth="2.6" />
                <path d="m117 79 12 12" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            </g>
        </>
    ),
    shield: (
        <>
            <path className="ui-art-fill" d="M74 14 112 28v26c0 22-15 36-38 44-23-8-38-22-38-44V28z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
            <path className="ui-art-float ui-art-accent" d="m58 56 12 12 22-24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
        </>
    ),
    backup: (
        <>
            <ellipse className="ui-art-fill" cx="74" cy="30" rx="40" ry="12" stroke="currentColor" strokeWidth="2" />
            <path className="ui-art-fill" d="M34 30v24c0 7 18 12 40 12s40-5 40-12V30M34 54v22c0 7 18 12 40 12s40-5 40-12V54" stroke="currentColor" strokeWidth="2" />
            <circle className="ui-art-float ui-art-accent" cx="112" cy="78" r="12" fill="var(--bg-2)" stroke="currentColor" strokeWidth="2.4" />
            <path className="ui-art-accent" d="M112 73v10m-4-4 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </>
    ),
    cluster: (
        <>
            <rect className="ui-art-fill" x="16" y="24" width="48" height="34" rx="9" stroke="currentColor" strokeWidth="2" />
            <rect className="ui-art-fill" x="84" y="24" width="48" height="34" rx="9" stroke="currentColor" strokeWidth="2" />
            <rect className="ui-art-fill" x="50" y="68" width="48" height="26" rx="9" stroke="currentColor" strokeWidth="2" />
            <path d="M40 58v5h34v5M108 58v5H74" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            <circle className="ui-art-float ui-art-accent" cx="40" cy="41" r="4" fill="currentColor" />
        </>
    ),
    box: (
        <>
            <path className="ui-art-fill" d="M74 16 120 36v38L74 94 28 74V36z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
            <path d="M28 36l46 20 46-20M74 56v38" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
            <circle className="ui-art-float ui-art-accent" cx="116" cy="22" r="7" fill="none" stroke="currentColor" strokeWidth="2.4" />
        </>
    ),
    network: (
        <>
            <path d="M74 30v22M74 52 36 74M74 52l38 22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            <circle className="ui-art-fill" cx="74" cy="24" r="12" stroke="currentColor" strokeWidth="2" />
            <circle className="ui-art-fill" cx="32" cy="78" r="12" stroke="currentColor" strokeWidth="2" />
            <circle className="ui-art-fill" cx="116" cy="78" r="12" stroke="currentColor" strokeWidth="2" />
            <circle className="ui-art-float ui-art-accent" cx="74" cy="24" r="4" fill="currentColor" />
        </>
    ),
    key: (
        <>
            <rect className="ui-art-fill" x="26" y="40" width="96" height="48" rx="12" stroke="currentColor" strokeWidth="2" />
            <path d="M48 40V30a26 26 0 0 1 52 0v10" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            <g className="ui-art-float ui-art-accent">
                <circle cx="74" cy="60" r="6" fill="currentColor" />
                <path d="M74 64v12" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            </g>
        </>
    ),
    bell: (
        <>
            <path className="ui-art-fill" d="M74 18c-18 0-28 13-28 30v14l-9 12h74l-9-12V48c0-17-10-30-28-30z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
            <path d="M64 80a10 10 0 0 0 20 0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            <circle className="ui-art-float ui-art-accent" cx="108" cy="24" r="6" fill="none" stroke="currentColor" strokeWidth="2.4" />
        </>
    ),
    clock: (
        <>
            <circle className="ui-art-fill" cx="74" cy="52" r="38" stroke="currentColor" strokeWidth="2" />
            <path className="ui-art-float ui-art-accent" d="M74 30v22l15 10" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </>
    ),
    check: (
        <>
            <circle className="ui-art-fill" cx="74" cy="52" r="38" stroke="currentColor" strokeWidth="2" />
            <path className="ui-art-float ui-art-accent" d="m56 53 13 13 24-27" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
        </>
    ),
};

/**
 * Empty state with a small line illustration. `art`: list | search | shield | backup | cluster |
 * box | network | key | bell | clock | check. Without `title` a short default for the art is used
 * (`common:empty.art.*`); `children` is the specific hint; `action` is the next step (a button or link). `compact` shrinks it for table cells and panels.
 * The illustration is decorative (aria-hidden); the text carries the meaning.
 */
export function EmptyState({ art = "list", title, children, className, compact, action }) {
    const id = useId();
    const { t } = useTranslation();
    // The key picture is shared by Users, External Secrets and cert-manager panels, so its old
    // "No secrets or certificates" default title was wrong on most of them: use the neutral one.
    if (title === undefined) title = t(`common:empty.art.${ART[art] && art !== "key" ? art : "list"}`);
    return (
        <div className={cn("ui-empty", compact && "ui-empty-compact", className)} data-art={art} aria-labelledby={title ? id : undefined}>
            <svg viewBox="0 0 148 104" fill="none" aria-hidden="true" focusable="false">
                {ART[art] || ART.list}
            </svg>
            {title ? <b id={id}>{title}</b> : null}
            {children ? <p>{children}</p> : null}
            {action ? <div className="ui-empty-action">{action}</div> : null}
        </div>
    );
}

export default EmptyState;

const STATUS_TONE = {
    Healthy: "green", Ready: "green", Running: "green", Bound: "green", Normal: "green", Complete: "green", Completed: "green", Succeeded: "green",
    Available: "green", Active: "green", ReadyToUse: "green",
    Degraded: "orange", Warning: "orange",
    Pending: "amber", Paused: "amber", InProgress: "amber", New: "amber",
    Migrating: "blue", SchedulingDisabled: "blue",
    NotReady: "red", Failed: "red", Error: "red", CrashLoopBackOff: "red", ImagePullBackOff: "red", ErrImagePull: "red", OOMKilled: "red", Evicted: "red", Terminating: "orange", ContainerCreating: "amber", PartiallyFailed: "red", Unknown: "muted",
};
const KNOWN_LABELS = new Set(["Healthy", "Ready", "Running", "Bound", "Normal", "Complete", "Degraded", "Warning", "Pending", "Paused", "Migrating", "SchedulingDisabled", "NotReady", "Failed"]);

/** Group items by a status string into StatusBar segments (known statuses get a tone and a translated label). */
export function tallyStatus(items, pick, t) {
    const order = [];
    const counts = new Map();
    for (const it of items || []) {
        const s = String(pick(it) ?? "Unknown");
        if (!counts.has(s)) order.push(s);
        counts.set(s, (counts.get(s) || 0) + 1);
    }
    return order.map((s) => ({
        key: s,
        value: counts.get(s),
        tone: STATUS_TONE[s] || "blue",
        label: KNOWN_LABELS.has(s) ? t(`common:status.${s}`) : s,
    }));
}

/** A card with a ring on the left and a title / lead / status bar on the right. */
export function SummaryCard({ ring, title, lead, children, className, ...rest }) {
    return (
        <div className={cn("card ui-summary", className)} {...rest}>
            {ring}
            <div className="grow">
                <h2>{title}</h2>
                {lead ? <p className="lead">{lead}</p> : null}
                <div className="mt-3">{children}</div>
            </div>
        </div>
    );
}

/**
 * Slim stat strip for list pages: 2-4 numbers (`stats: [{ key, label, value }]`) and one compact
 * chart as `children`. It stacks on narrow screens. The group is named by `ariaLabel`; the chart
 * inside carries its own accessible name and visible legend/values.
 */
export function StatStrip({ stats, ariaLabel, children, className }) {
    return (
        <div className={cn("card ui-strip", className)} role="group" aria-label={ariaLabel}>
            <dl className="ui-strip-stats">
                {stats.map((s) => (
                    <div key={s.key}>
                        <dt>{s.label}</dt>
                        <dd>{s.value}</dd>
                    </div>
                ))}
            </dl>
            {children ? <div className="ui-strip-viz">{children}</div> : null}
        </div>
    );
}

/**
 * Tiny stacked column chart over time. `buckets`: [{ key, segments: [{ key, value, tone }] }].
 * `startLabel` / `endLabel` are printed under the first and last column; each column has a
 * `title` with its counts. Pair it with a StatusBar legend so colour is never the only cue.
 */
export function BucketBars({ buckets, startLabel, endLabel, ariaLabel, height = 44 }) {
    const peak = Math.max(1, ...buckets.map((b) => b.segments.reduce((n, s) => n + s.value, 0)));
    return (
        <div className="ui-buckets">
            <div className="ui-buckets-cols" style={{ height }} role="img" aria-label={ariaLabel}>
                {buckets.map((b) => {
                    const sum = b.segments.reduce((n, s) => n + s.value, 0);
                    return (
                        <span key={b.key} className="ui-buckets-col" title={b.title}>
                            <span className="ui-buckets-stack" style={{ height: `${(sum / peak) * 100}%` }}>
                                {b.segments
                                    .filter((s) => s.value > 0)
                                    .map((s) => (
                                        <i key={s.key} style={{ flexGrow: s.value, "--c": toneColor(s.tone) }} />
                                    ))}
                            </span>
                        </span>
                    );
                })}
            </div>
            <div className="ui-buckets-axis" aria-hidden="true">
                <span>{startLabel}</span>
                <span>{endLabel}</span>
            </div>
        </div>
    );
}

/**
 * A short list of labelled bars (e.g. usage per namespace). `rows`: [{ key, label, sub?, value, max, tone, text }].
 * Each row shows its label and value as text, so the bar is only a visual aid.
 */
export function BarList({ rows, ariaLabel }) {
    return (
        <ul className="ui-barlist" aria-label={ariaLabel}>
            {rows.map((r) => (
                <li key={r.key}>
                    <span className="ui-barlist-l" title={r.sub ? `${r.label} (${r.sub})` : r.label}>
                        {r.label}
                        {r.sub ? <small>{r.sub}</small> : null}
                    </span>
                    <MiniBar value={r.value} max={r.max} tone={r.tone} text={r.text} />
                </li>
            ))}
        </ul>
    );
}

const CATEGORY_TONES = ["blue", "teal", "purple", "amber", "orange", "muted"];

/** Group items by a plain label into StatusBar segments, cycling through distinct tones (most common first). */
export function tallyBy(items, pick) {
    const counts = new Map();
    for (const it of items || []) {
        const k = String(pick(it));
        counts.set(k, (counts.get(k) || 0) + 1);
    }
    return [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([label, value], i) => ({ key: label, label, value, tone: CATEGORY_TONES[i % CATEGORY_TONES.length] }));
}

/**
 * Placeholder rows shown while a list or panel loads (instead of a "Loading…" line or a spinner).
 * Announced once to assistive technology as a busy region.
 */
export function LoadingRows({ rows = 4, className }) {
    const { t } = useTranslation();
    return (
        <div className={cn("ui-loading-rows", className)} role="status" aria-busy="true" aria-label={t("common:states.loading")}>
            {Array.from({ length: rows }, (_, i) => (
                <div key={i} className="shimmer" style={{ width: `${92 - ((i * 13) % 35)}%` }} />
            ))}
        </div>
    );
}
