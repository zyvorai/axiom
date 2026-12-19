import { seriesStats } from "@/lib/chartData.mjs";
import "@/styles/charts.css";

/**
 * Tiny line chart for table cells and cards. `values` is a plain number array, oldest first; the
 * y range is the series' own min..max (so it shows shape, the printed number gives the value).
 * `label` is the accessible summary. Fewer than two points renders a dash, never a made-up line.
 */
export default function Spark({ values, label, width = 84, height = 24, tone = "var(--blue-btn)", className = "" }) {
    const s = seriesStats(values);
    if (!s) {
        return (
            <span className={`cg-spark-empty ${className}`} aria-hidden="true">
                –
            </span>
        );
    }
    const pad = 3;
    const span = s.max - s.min || 1;
    const pts = values.map((v, i) => [pad + (i / (values.length - 1)) * (width - pad * 2), pad + (1 - (Number(v) - s.min) / span) * (height - pad * 2)]);
    const [lx, ly] = pts[pts.length - 1];
    return (
        <svg className={`cg-spark ${className}`} width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} style={{ "--c": tone }}>
            <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="var(--c)" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" />
            <circle cx={lx} cy={ly} r="2.75" fill="var(--c)" stroke="var(--bg-2)" strokeWidth="1.5" />
        </svg>
    );
}
