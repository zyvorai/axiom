import { Cell, Pie, PieChart } from "recharts";
import { useReducedMotion } from "framer-motion";

/**
 * Donut with the total in the middle and a legend list.
 * segments: [{ key, label, value, tone }] - zero-value segments are dropped from the ring but kept in the legend.
 */
export default function StatusDonut({ segments, size = 168, total, totalLabel, label }) {
    const reduced = useReducedMotion();
    const live = segments.filter((s) => s.value > 0);
    const sum = total ?? segments.reduce((a, s) => a + s.value, 0);
    return (
        <div className="dash-donut">
            <div className="dash-donut-ring" style={{ width: size, height: size }} role="img" aria-label={label}>
                <PieChart width={size} height={size}>
                    <Pie
                        data={live.length ? live : [{ key: "none", value: 1 }]}
                        dataKey="value"
                        nameKey="key"
                        innerRadius={size / 2 - 17}
                        outerRadius={size / 2 - 3}
                        paddingAngle={live.length > 1 ? 3 : 0}
                        cornerRadius={live.length > 1 ? 5 : 0}
                        startAngle={90}
                        endAngle={-270}
                        stroke="none"
                        isAnimationActive={!reduced}
                        animationDuration={900}
                    >
                        {(live.length ? live : [{ key: "none", tone: "var(--dash-track)" }]).map((s) => (
                            <Cell key={s.key} fill={s.tone} />
                        ))}
                    </Pie>
                </PieChart>
                <div className="dash-ring-c">
                    <b>{sum}</b>
                    <span>{totalLabel}</span>
                </div>
            </div>
            <ul className="dash-legend">
                {segments.map((s) => (
                    <li key={s.key}>
                        <i style={{ background: s.tone }} aria-hidden="true" />
                        <span>{s.label}</span>
                        <b>{s.value}</b>
                    </li>
                ))}
            </ul>
        </div>
    );
}
