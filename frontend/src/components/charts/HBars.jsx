import { useRef } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle } from "lucide-react";
import { ChartTip, useChartTip } from "./useChartTip";
import "@/styles/charts.css";

const TONES = { blue: "var(--blue-btn)", green: "var(--green)", amber: "var(--amber)", red: "var(--red)", teal: "var(--teal)", purple: "var(--purple)" };

/**
 * Ranked horizontal bars with the value as text at the end of each row. rows: [{ key, label, sub?,
 * value, max?, text, tone?, to?, tip?, flag? }]. `flag` adds a warning icon (so a hot row is not
 * only a different colour). Rows that link are keyboard focusable and show their `tip`. With
 * `focusable`, rows that do not link are one tab stop too: Up/Down/Home/End move between them and
 * each shows its `tip` (default "label: value") on focus.
 */
export default function HBars({ rows, max, ariaLabel, focusable = false }) {
    const { ref, tip, bind } = useChartTip();
    const list = useRef(null);
    const move = (e, idx) => {
        const next = { ArrowDown: idx + 1, ArrowUp: idx - 1, Home: 0, End: rows.length - 1 }[e.key];
        if (next === undefined) return;
        e.preventDefault();
        list.current?.querySelector(`[data-row="${Math.max(0, Math.min(rows.length - 1, next))}"]`)?.focus();
    };
    const top = max ?? Math.max(1, ...rows.map((r) => r.max ?? r.value));
    return (
        <div className="cg-wrap" ref={ref}>
            <ul className="cg-hbars" aria-label={ariaLabel} ref={list}>
                {rows.map((r, idx) => {
                    const pct = Math.max(0, Math.min(100, ((r.value ?? 0) / (r.max ?? top)) * 100));
                    const body = (
                        <>
                            <span className="cg-hb-l" title={r.sub ? `${r.label} (${r.sub})` : r.label}>
                                {r.label}
                                {r.sub ? <small>{r.sub}</small> : null}
                            </span>
                            <span className="cg-hb-track" aria-hidden="true">
                                <i style={{ width: `${pct}%`, "--c": TONES[r.tone] || r.tone || TONES.blue }} />
                            </span>
                            <span className="cg-hb-v">
                                {r.flag ? <AlertTriangle size={12} aria-hidden="true" /> : null}
                                {r.text}
                            </span>
                        </>
                    );
                    return (
                        <li key={r.key}>
                            {r.to ? (
                                <Link to={r.to} className="cg-hb-row" {...bind(r.tip || `${r.label}: ${r.text}`)}>
                                    {body}
                                </Link>
                            ) : focusable ? (
                                <div
                                    className="cg-hb-row"
                                    role="group"
                                    data-row={idx}
                                    tabIndex={idx === 0 ? 0 : -1}
                                    aria-label={r.tip || `${r.label}: ${r.text}`}
                                    {...bind(r.tip || `${r.label}: ${r.text}`, (e) => move(e, idx))}
                                >
                                    {body}
                                </div>
                            ) : (
                                <div className="cg-hb-row">{body}</div>
                            )}
                        </li>
                    );
                })}
            </ul>
            <ChartTip tip={tip} />
        </div>
    );
}
