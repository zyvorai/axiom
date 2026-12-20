import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { axisTop, trendSummary } from "@/lib/chartData.mjs";
import "@/styles/charts.css";

/**
 * Usage-over-time line chart for a percentage series (points: [{ at, v }]; `at` is shown as given).
 * Built to be read, not only looked at: a takeaway sentence as its title, a labelled y axis (units
 * in the caption), first/last sample labels, a one-line text summary, a legend that names the line
 * style and marker shape (not only a colour), and a keyboard readout (focus the chart, then
 * Left/Right/Home/End step through the samples, Escape returns to the latest). With fewer than two
 * samples it says so instead of drawing a flat line.
 */
export default function TrendChart({ name, points, tone = "var(--dash-blue)", marker = "circle", dash = false, height = 156 }) {
    const { t } = useTranslation();
    const gid = `tc-${useId().replace(/:/g, "")}`;
    const sum = trendSummary(points);
    const rows = (points || []).filter((p) => Number.isFinite(Number(p?.v))).map((p) => ({ at: String(p.at ?? ""), v: Number(p.v) }));
    const [sel, setSel] = useState(null);
    const last = rows.length - 1;
    const idx = sel == null ? last : Math.min(sel, last);

    if (!sum) {
        return (
            <div className="tc" data-testid="trend-chart" data-state="empty">
                <p className="tc-take">{t("pages:insight.trend.emptyTitle", { name })}</p>
                <div className="dash-empty">{t("pages:insight.trend.empty", { count: rows.length })}</div>
            </div>
        );
    }

    const top = axisTop(rows.map((r) => r.v));
    const x = (i) => (rows.length === 1 ? 0 : (i / last) * 100);
    const y = (v) => 100 - (Math.max(0, Math.min(top, v)) / top) * 100;
    const line = rows.map((r, i) => `${i ? "L" : "M"}${x(i).toFixed(2)} ${y(r.v).toFixed(2)}`).join(" ");
    const area = `${line} L100 100 L0 100 Z`;
    const round = (v) => Math.round(v);
    const take = sum.steady
        ? t("pages:insight.trend.steady", { name, min: round(sum.min), max: round(sum.max), last: round(sum.last) })
        : t("pages:insight.trend.peak", { name, max: round(sum.max), at: sum.maxAt, last: round(sum.last) });
    const summary = t("pages:insight.trend.summary", { min: round(sum.min), avg: round(sum.avg), max: round(sum.max), last: round(sum.last), n: sum.n });
    const cur = rows[idx];
    const readout = t("pages:insight.trend.readout", { at: cur.at, value: round(cur.v) });
    const key = (e) => {
        const next = { ArrowRight: idx + 1, ArrowLeft: idx - 1, Home: 0, End: last }[e.key];
        if (e.key === "Escape") {
            setSel(null);
            return;
        }
        if (next === undefined) return;
        e.preventDefault();
        setSel(Math.max(0, Math.min(last, next)));
    };
    const ticks = [top, top / 2, 0];
    const shape = marker === "square" ? "tc-dot tc-sq" : "tc-dot";
    return (
        <div className="tc" data-testid="trend-chart" data-state="ready" style={{ "--tc": tone }}>
            <p className="tc-take">{take}</p>
            <div className="tc-plot" style={{ height }}>
                <div className="tc-y" aria-hidden="true">
                    {ticks.map((v) => (
                        <span key={v} style={{ top: `${y(v)}%` }}>
                            {round(v)}%
                        </span>
                    ))}
                </div>
                <div
                    className="tc-area"
                    role="group"
                    tabIndex={0}
                    aria-label={t("pages:insight.trend.aria", { name, take })}
                    aria-describedby={`${gid}-r`}
                    onKeyDown={key}
                    onBlur={() => setSel(null)}
                    onMouseMove={(e) => {
                        const r = e.currentTarget.getBoundingClientRect();
                        if (r.width > 0) setSel(Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * last));
                    }}
                    onMouseLeave={() => setSel(null)}
                >
                    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                        <defs>
                            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor={tone} stopOpacity="0.28" />
                                <stop offset="100%" stopColor={tone} stopOpacity="0" />
                            </linearGradient>
                        </defs>
                        {ticks.map((v) => (
                            <line key={v} x1="0" x2="100" y1={y(v)} y2={y(v)} className="tc-grid" vectorEffect="non-scaling-stroke" />
                        ))}
                        <path d={area} fill={`url(#${gid})`} />
                        <path d={line} fill="none" stroke={tone} strokeWidth="2.25" strokeDasharray={dash ? "6 4" : undefined} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
                    </svg>
                    <i className="tc-cursor" aria-hidden="true" style={{ left: `${x(idx)}%` }} data-active={sel != null} />
                    <i className={shape} aria-hidden="true" style={{ left: `${x(idx)}%`, top: `${y(cur.v)}%` }} />
                </div>
            </div>
            <div className="tc-x" aria-hidden="true">
                <span>{rows[0].at}</span>
                <span>{rows[last].at}</span>
            </div>
            <p id={`${gid}-r`} className="tc-read" role="status" aria-live="polite" data-testid="trend-readout">
                {readout}
            </p>
            <p className="tc-sum" data-testid="trend-summary">
                {summary}
            </p>
            <ul className="tc-legend" aria-label={t("pages:insight.trend.legend")}>
                <li>
                    <svg width="28" height="12" viewBox="0 0 28 12" aria-hidden="true" focusable="false">
                        <line x1="1" x2="27" y1="6" y2="6" stroke={tone} strokeWidth="2.25" strokeDasharray={dash ? "6 4" : undefined} />
                        {marker === "square" ? <rect x="10" y="2" width="8" height="8" fill={tone} /> : <circle cx="14" cy="6" r="4" fill={tone} />}
                    </svg>
                    {t("pages:insight.trend.legendItem", { name, shape: t(`pages:insight.trend.${marker === "square" ? "square" : "circle"}`), style: t(`pages:insight.trend.${dash ? "dashed" : "solid"}`) })}
                </li>
                <li className="tc-keys">{t("pages:insight.trend.keys")}</li>
            </ul>
        </div>
    );
}
