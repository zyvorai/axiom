import { Link } from "react-router-dom";
import { AlertTriangle } from "lucide-react";
import { ChartTip, useChartTip } from "./useChartTip";
import "@/styles/charts.css";

const TONES = { blue: "var(--blue-btn)", green: "var(--green)", amber: "var(--amber)", red: "var(--red)", teal: "var(--teal)", purple: "var(--purple)" };

/**
 * Ranked horizontal bars with the value as text at the end of each row. rows: [{ key, label, sub?,
 * value, max?, text, tone?, to?, tip?, flag? }]. `flag` adds a warning icon (so a hot row is not
 * only a different colour). Rows that link are keyboard focusable and show their `tip`.
 */
export default function HBars({ rows, max, ariaLabel }) {
    const { ref, tip, bind } = useChartTip();
    const top = max ?? Math.max(1, ...rows.map((r) => r.max ?? r.value));
    return (
        <div className="cg-wrap" ref={ref}>
            <ul className="cg-hbars" aria-label={ariaLabel}>
                {rows.map((r) => {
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
