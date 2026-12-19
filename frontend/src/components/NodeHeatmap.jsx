import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { motion, useReducedMotion } from "framer-motion";
import { heatLevel, useNodeHeat } from "@/lib/nodeHeat";

const METRICS = ["cpu", "memory", "pods"];

/**
 * Grid of one tile per node, shaded by CPU / memory / pod pressure. The percentage is printed
 * in every tile and in its accessible name, so the shade is never the only signal.
 */
export default function NodeHeatmap({ nodes, compact = false }) {
    const { t } = useTranslation();
    const reduced = useReducedMotion();
    const [metric, setMetric] = useState("cpu");
    const heat = useNodeHeat(nodes);
    const metricLabel = (m) => t(`nav:dash.heat.metric.${m}`);

    return (
        <div className={`dash-heat${compact ? " compact" : ""}`} data-testid="node-heatmap">
            <div className="dash-heat-bar">
                <div role="group" aria-label={t("nav:dash.heat.metricGroup")} className="dash-seg">
                    {METRICS.map((m) => (
                        <button key={m} type="button" aria-pressed={metric === m} onClick={() => setMetric(m)}>
                            {metricLabel(m)}
                        </button>
                    ))}
                </div>
                <div className="dash-heat-key" aria-hidden="true">
                    <span>{t("nav:dash.heat.low")}</span>
                    {[0, 1, 2, 3].map((l) => (
                        <i key={l} data-level={l} />
                    ))}
                    <span>{t("nav:dash.heat.high")}</span>
                </div>
            </div>
            <ul className="dash-heat-grid">
                {heat.map((n, i) => {
                    const v = n[metric];
                    const level = v == null ? "none" : heatLevel(v);
                    const levelText = v == null ? t("nav:dash.heat.noData") : t(`nav:dash.heat.level.${level}`);
                    const detail =
                        metric === "pods" ? t("nav:dash.heat.podsOf", { used: n.podCount, cap: n.podCap }) : `${t("nav:dash.heat.cpu")} ${n.cpu ?? "–"}% · ${t("nav:dash.heat.mem")} ${n.memory ?? "–"}%`;
                    return (
                        <motion.li
                            key={n.name}
                            initial={reduced ? false : { opacity: 0, scale: 0.92 }}
                            whileInView={{ opacity: 1, scale: 1 }}
                            viewport={{ once: true, margin: "0px 0px -6% 0px" }}
                            transition={{ type: "spring", stiffness: 260, damping: 26, delay: reduced ? 0 : Math.min(i, 14) * 0.03 }}
                        >
                            <Link
                                to={`/nodes/${encodeURIComponent(n.name)}`}
                                className="dash-heat-tile"
                                data-level={level}
                                title={`${n.name} · ${metricLabel(metric)} ${v == null ? "–" : `${v}%`} · ${detail}`}
                                aria-label={t("nav:dash.heat.tileAria", {
                                    name: n.name,
                                    metric: metricLabel(metric),
                                    value: v == null ? levelText : `${v}%`,
                                    level: levelText,
                                })}
                            >
                                <span className="nm">{n.name}</span>
                                <b>{v == null ? "–" : `${v}%`}</b>
                                <span className="lv">{levelText}</span>
                                <i className="fill" aria-hidden="true" style={{ width: `${v ?? 0}%` }} />
                                {!compact && <small>{detail}</small>}
                            </Link>
                        </motion.li>
                    );
                })}
            </ul>
        </div>
    );
}
