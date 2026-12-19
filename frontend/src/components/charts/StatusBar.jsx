import { motion, useReducedMotion } from "framer-motion";

/**
 * Labelled stacked bar. segments: [{ key, label, value, tone }]. Segments grow in from the left.
 */
export default function StatusBar({ title, caption, segments }) {
    const reduced = useReducedMotion();
    const total = segments.reduce((a, s) => a + s.value, 0);
    return (
        <div className="dash-sbar">
            <div className="dash-sbar-h">
                <span>{title}</span>
                <b>{caption}</b>
            </div>
            <div className="dash-sbar-track" role="img" aria-label={`${title}: ${caption}`}>
                {total > 0 &&
                    segments
                        .filter((s) => s.value > 0)
                        .map((s) => (
                            <motion.i
                                key={s.key}
                                style={{ background: s.tone, flexGrow: s.value }}
                                initial={reduced ? false : { scaleX: 0, opacity: 0 }}
                                animate={{ scaleX: 1, opacity: 1 }}
                                transition={{ duration: 0.7, ease: [0.28, 0.11, 0.32, 1] }}
                            />
                        ))}
            </div>
            <ul className="dash-sbar-key">
                {segments.map((s) => (
                    <li key={s.key}>
                        <i style={{ background: s.tone }} aria-hidden="true" />
                        {s.label} <b>{s.value}</b>
                    </li>
                ))}
            </ul>
        </div>
    );
}
