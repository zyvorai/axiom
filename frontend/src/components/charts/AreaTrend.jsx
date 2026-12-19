import { useId } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useReducedMotion } from "framer-motion";

/**
 * Smooth usage-over-time area chart. `points` is [{ at, v }] with v in percent.
 * Axes are hidden; the scale is zoomed to the data (values are in the tooltip).
 */
export default function AreaTrend({ points, tone = "var(--dash-blue)", height = 150, formatTime, label }) {
    const reduced = useReducedMotion();
    const gid = `at-${useId().replace(/:/g, "")}`;
    const rows = (points || []).map((p, i) => ({ i, at: p.at, v: p.v }));
    const last = rows.length - 1;
    // zoom the (hidden) y axis to the data so small swings stay readable; never beyond 100%
    const top = Math.min(100, Math.max(20, Math.ceil((Math.max(0, ...rows.map((r) => r.v)) * 1.35) / 10) * 10));
    return (
        <div role="img" aria-label={label} style={{ height }}>
            <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={rows} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                    <defs>
                        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={tone} stopOpacity={0.32} />
                            <stop offset="100%" stopColor={tone} stopOpacity={0} />
                        </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="var(--dash-grid)" strokeDasharray="3 5" />
                    <XAxis dataKey="i" hide />
                    <YAxis hide domain={[0, top]} />
                    <Tooltip
                        cursor={{ stroke: "var(--dash-grid-strong)", strokeWidth: 1 }}
                        contentStyle={{
                            background: "var(--bg-elevated)",
                            border: "1px solid var(--line)",
                            borderRadius: 12,
                            color: "var(--ink)",
                            fontSize: 12,
                            boxShadow: "var(--card-shadow)",
                        }}
                        itemStyle={{ color: "var(--ink)" }}
                        formatter={(v) => [`${Math.round(v)}%`, label]}
                        labelFormatter={(_, payload) => (payload?.[0] && formatTime ? formatTime(payload[0].payload.at) : "")}
                    />
                    <Area
                        type="monotone"
                        dataKey="v"
                        stroke={tone}
                        strokeWidth={2.25}
                        fill={`url(#${gid})`}
                        isAnimationActive={!reduced}
                        animationDuration={900}
                        dot={(p) =>
                            p.index === last ? (
                                <circle key="last" cx={p.cx} cy={p.cy} r={4.5} fill={tone} stroke="var(--bg-elevated)" strokeWidth={2} />
                            ) : (
                                <g key={p.index} />
                            )
                        }
                        activeDot={{ r: 4.5, fill: tone, stroke: "var(--bg-elevated)", strokeWidth: 2 }}
                    />
                </AreaChart>
            </ResponsiveContainer>
        </div>
    );
}
