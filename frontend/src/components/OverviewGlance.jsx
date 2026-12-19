import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Skeleton } from "@/components/ui/skeleton";
import StatusBar from "@/components/charts/StatusBar";
import Gauge from "@/components/charts/Gauge";
import HBars from "@/components/charts/HBars";
import Heatmap from "@/components/charts/Heatmap";
import EventLane from "@/components/charts/EventLane";
import { SceneQuiet } from "@/components/charts/Illustrations";
import { PHASES, namespacePhaseMatrix, phaseTotals, restartLeaders } from "@/lib/chartData.mjs";
import "@/styles/charts.css";

const PHASE_TONE = { running: "var(--green)", pending: "var(--amber)", done: "var(--blue-btn)", failing: "var(--red)" };

function CardSkeleton({ h = "h-36" }) {
    return <Skeleton className={`${h} w-full rounded-2xl bg-muted`} aria-hidden="true" />;
}

/** Overview graphics from data the API already returns: pod phases, headroom, restarts, namespaces, events. */
export default function OverviewGlance({ overview, pods, events, nodes }) {
    const { t } = useTranslation();
    const podsReady = Array.isArray(pods);
    const totals = podsReady ? phaseTotals(pods) : null;
    const phaseLabel = (p) => t(`pages:charts.phases.${p}`);

    const podCap = Array.isArray(nodes) ? nodes.reduce((n, x) => n + (Number(x.allocatablePods) || 0), 0) : 0;
    const podUsed = Array.isArray(nodes) ? nodes.reduce((n, x) => n + (Number(x.pods) || 0), 0) : 0;
    const storagePct = overview.storageCapacityBytes > 0 ? (overview.storageUsedBytes / overview.storageCapacityBytes) * 100 : null;
    const gauges = [
        { key: "cpu", label: t("pages:charts.headroom.cpu"), value: overview.cpuPercent },
        { key: "memory", label: t("pages:charts.headroom.memory"), value: overview.memoryPercent },
        ...(storagePct != null
            ? [{ key: "storage", label: t("pages:charts.headroom.storage"), value: storagePct, detail: t("pages:charts.headroom.detail", { used: `${overview.storageUsedTb} TB`, cap: `${overview.storageCapacityTb} TB` }) }]
            : []),
        ...(podCap > 0 ? [{ key: "pods", label: t("pages:charts.headroom.pods"), value: (podUsed / podCap) * 100, detail: t("pages:charts.headroom.detail", { used: podUsed, cap: podCap }) }] : []),
    ];

    const leaders = podsReady ? restartLeaders(pods, 5) : [];
    const topRestarts = leaders[0]?.restarts || 1;
    const matrix = podsReady ? namespacePhaseMatrix(pods, 8) : [];

    return (
        <div data-testid="overview-glance">
            <div className="dash-grid three">
                <div className="dash-card" data-testid="chart-pod-phases">
                    <div className="dash-card-h">
                        <h3>{t("pages:charts.phases.title")}</h3>
                        <Link to="/pods">{t("nav:dash.viewAll")}</Link>
                    </div>
                    {!podsReady ? (
                        <CardSkeleton h="h-24" />
                    ) : totals.total === 0 ? (
                        <div className="dash-empty">{t("pages:charts.noHistory")}</div>
                    ) : (
                        <StatusBar
                            title={t("nav:dash.pods")}
                            caption={`${totals.total}`}
                            segments={PHASES.map((p) => ({ key: p, label: phaseLabel(p), value: totals[p], tone: PHASE_TONE[p] }))}
                        />
                    )}
                </div>

                <div className="dash-card" data-testid="chart-headroom">
                    <div className="dash-card-h">
                        <h3>{t("pages:charts.headroom.title")}</h3>
                    </div>
                    <div className="cg-gauges">
                        {gauges.map((g) => (
                            <Gauge key={g.key} label={g.label} value={g.value} detail={g.detail} />
                        ))}
                    </div>
                </div>

                <div className="dash-card" data-testid="chart-restarts">
                    <div className="dash-card-h">
                        <h3>{t("pages:charts.restarts.title")}</h3>
                    </div>
                    {!podsReady ? (
                        <CardSkeleton h="h-24" />
                    ) : leaders.length === 0 ? (
                        <div className="dash-empty">{t("pages:charts.restarts.none")}</div>
                    ) : (
                        <HBars
                            ariaLabel={t("pages:charts.restarts.title")}
                            rows={leaders.map((p) => ({
                                key: `${p.namespace}/${p.name}`,
                                label: p.name,
                                sub: p.namespace,
                                value: p.restarts,
                                max: topRestarts,
                                text: t("pages:charts.restarts.text", { count: p.restarts }),
                                tone: p.restarts >= 5 ? "red" : "amber",
                                flag: p.restarts >= 5,
                                to: `/pods/${p.namespace}/${encodeURIComponent(p.name)}`,
                                tip: t("pages:charts.restarts.tip", { name: `${p.namespace}/${p.name}`, count: p.restarts }),
                            }))}
                        />
                    )}
                </div>
            </div>

            <div className="dash-grid two">
                <div className="dash-card" data-testid="chart-ns-heatmap">
                    <div className="dash-card-h">
                        <h3>{t("pages:charts.heat.title")}</h3>
                        <Link to="/namespaces">{t("nav:dash.viewAll")}</Link>
                    </div>
                    {!podsReady ? (
                        <CardSkeleton />
                    ) : matrix.length === 0 ? (
                        <div className="dash-empty">{t("pages:charts.noHistory")}</div>
                    ) : (
                        <>
                            <Heatmap
                                caption={t("pages:charts.heat.caption")}
                                rowHeader={t("pages:charts.heat.rowHeader")}
                                cols={PHASES.map((p) => ({ key: p, label: phaseLabel(p) }))}
                                rows={matrix.map((r) => ({
                                    key: r.key ?? "other",
                                    label: r.key ?? t("pages:charts.heat.other", { count: r.count }),
                                    cells: PHASES.map((p) => r[p]),
                                }))}
                                cellTip={(r, c, v) => t("pages:charts.heat.cell", { ns: r.label, phase: c.label, count: v })}
                            />
                            <div className="cg-heat-key" aria-hidden="true">
                                <span>{t("pages:charts.heat.low")}</span>
                                {[1, 2, 3, 4].map((l) => (
                                    <i key={l} data-level={l} />
                                ))}
                                <span>{t("pages:charts.heat.high")}</span>
                            </div>
                        </>
                    )}
                </div>

                <div className="dash-card" data-testid="chart-event-lane">
                    <div className="dash-card-h">
                        <h3>{t("pages:charts.events.title")}</h3>
                        <Link to="/events">{t("nav:dash.viewAll")}</Link>
                    </div>
                    {!Array.isArray(events) ? (
                        <CardSkeleton />
                    ) : events.length === 0 ? (
                        <div className="dash-empty">
                            <SceneQuiet />
                            {t("pages:charts.events.empty")}
                        </div>
                    ) : (
                        <>
                            <p className="cg-sub">{t("pages:charts.events.description")}</p>
                            <EventLane events={events} />
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}

