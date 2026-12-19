import { useTranslation } from "react-i18next";
import { AlertTriangle, CheckCircle2, OctagonAlert } from "lucide-react";
import { gaugeStatus } from "@/lib/chartData.mjs";
import "@/styles/charts.css";

const ICON = { ok: CheckCircle2, high: AlertTriangle, critical: OctagonAlert };
const TONE = { ok: "var(--green)", high: "var(--amber)", critical: "var(--red)" };

/**
 * Half-circle headroom gauge. `value` is how full something is (0-100). The state is a word plus
 * an icon as well as a colour, and ticks mark the 75 % and 90 % thresholds.
 */
export default function Gauge({ value, label, detail }) {
    const { t } = useTranslation();
    const pct = Math.max(0, Math.min(100, Math.round(Number.isFinite(value) ? value : 0)));
    const status = gaugeStatus(pct);
    const Icon = ICON[status];
    const R = 46;
    const cx = 60;
    const cy = 56;
    const tick = (p) => {
        const a = Math.PI * (1 - p / 100);
        return { x1: cx + (R - 8) * Math.cos(a), y1: cy - (R - 8) * Math.sin(a), x2: cx + (R + 6) * Math.cos(a), y2: cy - (R + 6) * Math.sin(a) };
    };
    const arc = `M ${cx - R} ${cy} A ${R} ${R} 0 0 1 ${cx + R} ${cy}`;
    const state = t(`pages:charts.gauge.${status}`);
    return (
        <figure className="cg-gauge" style={{ "--c": TONE[status] }} data-status={status}>
            <svg viewBox="0 0 120 66" role="img" aria-label={t("pages:charts.gauge.aria", { label, pct, state })}>
                <path d={arc} fill="none" stroke="var(--ui-track)" strokeWidth="9" strokeLinecap="round" pathLength="100" />
                {pct > 0 && <path d={arc} fill="none" stroke="var(--c)" strokeWidth="9" strokeLinecap="round" pathLength="100" strokeDasharray={`${pct} 100`} />}
                {[75, 90].map((p) => (
                    <line key={p} {...tick(p)} stroke="var(--ink-3)" strokeWidth="1.25" />
                ))}
                <text x={cx} y={cy - 6} textAnchor="middle" className="cg-gauge-n">
                    {pct}%
                </text>
            </svg>
            <figcaption>
                <b>{label}</b>
                <span className="cg-state">
                    <Icon size={12} aria-hidden="true" /> {state}
                </span>
                {detail ? <small>{detail}</small> : null}
            </figcaption>
        </figure>
    );
}
