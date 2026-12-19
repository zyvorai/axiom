import { useRef } from "react";
import { motion, useInView, useReducedMotion } from "framer-motion";

/**
 * Circular gauge. `value` is 0-100; `tone` is any CSS colour (a token var).
 * The arc draws in when it scrolls into view unless the user prefers reduced motion.
 */
export default function RingGauge({ value, size = 168, stroke = 12, tone = "var(--dash-blue)", label, children }) {
    const reduced = useReducedMotion();
    const ref = useRef(null);
    const seen = useInView(ref, { once: true, margin: "0px 0px -8% 0px" });
    const pct = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
    const r = (size - stroke) / 2;
    const c = 2 * Math.PI * r;
    const offset = c * (1 - pct / 100);
    return (
        <div className="dash-ring" style={{ width: size, height: size }} role="img" aria-label={label} ref={ref}>
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
                <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--dash-track)" strokeWidth={stroke} />
                <motion.circle
                    cx={size / 2}
                    cy={size / 2}
                    r={r}
                    fill="none"
                    stroke={tone}
                    strokeWidth={stroke}
                    strokeLinecap="round"
                    strokeDasharray={c}
                    initial={{ strokeDashoffset: reduced ? offset : c }}
                    animate={{ strokeDashoffset: reduced || seen ? offset : c }}
                    transition={{ duration: reduced ? 0 : 1.1, ease: [0.28, 0.11, 0.32, 1] }}
                    transform={`rotate(-90 ${size / 2} ${size / 2})`}
                />
            </svg>
            <div className="dash-ring-c">{children}</div>
        </div>
    );
}
