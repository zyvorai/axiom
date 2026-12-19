// Decorative product preview shown beside the sign-in card on wide screens:
// a stylised, non-interactive mini dashboard. The figures are illustrative,
// not live data, so the whole thing is hidden from assistive tech.
import { useTranslation } from "react-i18next";

const CPU = [34, 38, 31, 42, 47, 40, 52, 49, 58, 54, 61, 57];
const MEM = [48, 49, 49, 51, 50, 53, 54, 54, 56, 55, 57, 58];

function spark(series, w, h) {
    const max = 100;
    const step = w / (series.length - 1);
    const pts = series.map((v, i) => [i * step, h - (v / max) * h]);
    const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
    return { line, area: `${line} L${w} ${h} L0 ${h} Z` };
}

function Tile({ id, label, value, series, tone }) {
    const { line, area } = spark(series, 120, 36);
    return (
        <div className="login-preview-tile" data-tone={tone}>
            <p className="login-preview-label">{label}</p>
            <p className="login-preview-value">{value}</p>
            <svg viewBox="0 0 120 36" preserveAspectRatio="none" className="login-preview-spark" focusable="false">
                <defs>
                    <linearGradient id={`lp-${id}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stopColor="var(--tone-color)" stopOpacity="0.32" />
                        <stop offset="1" stopColor="var(--tone-color)" stopOpacity="0" />
                    </linearGradient>
                </defs>
                <path d={area} fill={`url(#lp-${id})`} />
                <path d={line} fill="none" stroke="var(--tone-color)" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            </svg>
        </div>
    );
}

const ROWS = [
    { id: "api", w: 82, tone: "emerald" },
    { id: "db", w: 64, tone: "emerald" },
    { id: "batch", w: 41, tone: "amber" },
];

export default function LoginPreview({ className = "" }) {
    const { t } = useTranslation();
    return (
        <div className={`login-preview ${className}`.trim()} aria-hidden="true">
            <div className="login-preview-bar">
                <span className="login-preview-dot" />
                <span className="login-preview-dot" />
                <span className="login-preview-dot" />
                <span className="login-preview-title">{t("auth:login.preview.title")}</span>
            </div>
            <div className="login-preview-body">
                <div className="login-preview-tiles">
                    <Tile id="cpu" label={t("auth:login.preview.cpu")} value="57%" series={CPU} tone="sky" />
                    <Tile id="mem" label={t("auth:login.preview.memory")} value="58%" series={MEM} tone="violet" />
                </div>
                <ul className="login-preview-rows">
                    {ROWS.map((r) => (
                        <li key={r.id} data-tone={r.tone}>
                            <span className="login-pill-dot" />
                            <span className="login-preview-name">{t(`auth:login.preview.${r.id}`)}</span>
                            <span className="login-preview-track">
                                <span style={{ width: `${r.w}%` }} />
                            </span>
                        </li>
                    ))}
                </ul>
            </div>
        </div>
    );
}
