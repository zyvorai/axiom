import { useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { ChartTip, useChartTip } from "./useChartTip";
import { bucketEvents } from "@/lib/chartData.mjs";
import "@/styles/charts.css";

/**
 * Event timeline over the last `hours`: one lane per type, one marker per time slot that had
 * events (diamond = Warning, circle = Normal; the marker grows with the count and carries it as
 * text when it is 2 or more). Markers are one tab stop with arrow keys; a hidden table lists the
 * same slots for assistive technology. Time slots with nothing draw nothing.
 */
export default function EventLane({ events, hours = 24, slots = 24, lanes = ["Warning", "Normal"], now }) {
    const { t, i18n } = useTranslation();
    const { ref, tip, bind } = useChartTip();
    const host = useRef(null);
    const ref0 = now || new Date();
    const buckets = useMemo(() => bucketEvents(events, ref0, hours, slots), [events, hours, slots, ref0.getTime() - (ref0.getTime() % 60000)]); // eslint-disable-line react-hooks/exhaustive-deps
    const fmt = (ms) => new Date(ms).toLocaleTimeString(i18n.language, { hour: "2-digit", minute: "2-digit" });
    const kinds = lanes.map((l) => (l === "Warning" ? "warning" : "normal"));
    const marks = [];
    kinds.forEach((k, li) => buckets.forEach((b, bi) => b[k] > 0 && marks.push({ k, li, bi, b, n: b[k] })));
    const total = marks.reduce((n, m) => n + m.n, 0);
    const text = (m) => {
        const base = t(`pages:charts.lane.${m.k}`, { count: m.n, from: fmt(m.b.start), to: fmt(m.b.end) });
        return m.k === "warning" && m.b.top.length ? `${base} - ${m.b.top.join(", ")}` : base;
    };
    const move = (e, idx) => {
        const next = { ArrowRight: idx + 1, ArrowLeft: idx - 1, Home: 0, End: marks.length - 1 }[e.key];
        if (next === undefined) return;
        e.preventDefault();
        host.current?.querySelector(`[data-mark="${Math.max(0, Math.min(marks.length - 1, next))}"]`)?.focus();
    };
    return (
        <div className="cg-wrap" ref={ref}>
            <div className="cg-lane" data-volatile ref={host} role="group" aria-label={t("pages:charts.lane.aria", { count: total, hours })}>
                {lanes.map((l, li) => (
                    <div key={l} className="cg-lane-row" data-kind={kinds[li]}>
                        <span className="cg-lane-name">{t(`pages:charts.lane.name.${kinds[li]}`)}</span>
                        <div className="cg-lane-track">
                            {marks.map((m, idx) =>
                                m.li !== li ? null : (
                                    <button
                                        key={m.bi}
                                        type="button"
                                        data-mark={idx}
                                        className="cg-mark"
                                        tabIndex={idx === 0 ? 0 : -1}
                                        style={{ left: `${((m.bi + 0.5) / slots) * 100}%`, "--s": `${Math.min(26, 12 + Math.sqrt(m.n) * 4)}px` }}
                                        aria-label={text(m)}
                                        {...bind(text(m), (e) => move(e, idx))}
                                    >
                                        {m.n > 1 ? <b aria-hidden="true">{m.n > 99 ? "99+" : m.n}</b> : null}
                                    </button>
                                )
                            )}
                        </div>
                    </div>
                ))}
                <div className="cg-lane-axis" aria-hidden="true">
                    <span>{t("pages:charts.lane.hoursAgo", { hours })}</span>
                    <span>{t("pages:charts.lane.now")}</span>
                </div>
            </div>
            <table className="sr-only">
                <caption>{t("pages:charts.lane.aria", { count: total, hours })}</caption>
                <tbody>
                    {marks.map((m, i) => (
                        <tr key={i}>
                            <td>{text(m)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
            <ChartTip tip={tip} />
        </div>
    );
}
