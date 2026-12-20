import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "@/lib/api";
import PageHeader from "@/components/PageHeader";
import StatusBadge from "@/components/StatusBadge";
import NodeHeatmap from "@/components/NodeHeatmap";
import HBars from "@/components/charts/HBars";
import { podLoadByNode } from "@/lib/chartData.mjs";
import Spark from "@/components/charts/Spark";
import { useNodeSeries } from "@/lib/nodeHeat";
import "@/styles/dashboard.css";
import { RingGauge, toneForPct } from "@/components/Viz";
import { Skeleton } from "@/components/ui/skeleton";
import { Cpu, MemoryStick, Boxes, Server, Ban, CheckCircle2, LogOut, CircuitBoard } from "lucide-react";
import { NODES } from "@/constants/testIds";
import { toast } from "sonner";
import { toastUndo } from "@/lib/undo";

// the one-click inverse of a node action (drain has none: it goes through its own confirm flow)
const INVERSE = { cordon: "uncordon", uncordon: "cordon" };
import { useTranslation } from "react-i18next";
import CopyButton from "@/components/CopyButton";

// Toast texts per node action (static keys so every string is checked).
function nodeActionRequested(t, action, name) {
    if (action === "cordon") return t("toasts:nodes.cordonRequested", { name });
    if (action === "uncordon") return t("toasts:nodes.uncordonRequested", { name });
    return t("toasts:nodes.drainRequested", { name });
}

function nodeActionFailed(t, action) {
    if (action === "cordon") return t("toasts:nodes.cordonFailed");
    if (action === "uncordon") return t("toasts:nodes.uncordonFailed");
    return t("toasts:nodes.drainFailed");
}

/** Pods per node against what each node allows, busiest first; the takeaway names the busiest. */
function PodLoad({ nodes }) {
    const { t } = useTranslation();
    const rows = podLoadByNode(nodes);
    const top = rows[0];
    return (
        <>
            <p className="cg-sub" data-testid="pod-load-takeaway">
                {t("pages:insight.nodes.takeaway", { name: top.name, used: top.used, cap: top.cap, pct: Math.round(top.pct) })}
            </p>
            <HBars
                focusable
                max={100}
                ariaLabel={t("pages:insight.nodes.title")}
                rows={rows.map((r) => ({
                    key: r.name,
                    label: r.name,
                    value: r.pct,
                    text: t("pages:insight.nodes.text", { used: r.used, cap: r.cap, pct: Math.round(r.pct) }),
                    tone: r.pct >= 90 ? "red" : r.pct >= 75 ? "amber" : "blue",
                    flag: r.pct >= 75,
                    to: `/nodes/${encodeURIComponent(r.name)}`,
                    tip: t("pages:insight.nodes.tip", { name: r.name, used: r.used, cap: r.cap, pct: Math.round(r.pct) }),
                }))}
            />
            <p className="cg-sub">{t("pages:insight.nodes.axis")}</p>
        </>
    );
}

export default function Nodes() {
    const { t } = useTranslation();
    const [nodes, setNodes] = useState(null);
    const [busy, setBusy] = useState("");
    const series = useNodeSeries(nodes);

    const load = () => api.get("/nodes").then((r) => setNodes(r.data));

    useEffect(() => {
        let alive = true;
        const tick = () => api.get("/nodes").then((r) => alive && setNodes(r.data));
        tick();
        const timer = setInterval(tick, 10000);
        return () => {
            alive = false;
            clearInterval(timer);
        };
    }, []);

    const act = async (name, action, path) => {
        setBusy(`${name}:${action}`);
        try {
            await api.post(`/nodes/${encodeURIComponent(name)}/${path}`);
            const back = INVERSE[action];
            if (back) {
                toastUndo(nodeActionRequested(t, action, name), async () => {
                    await api.post(`/nodes/${encodeURIComponent(name)}/${back}`);
                    await load();
                });
            } else toast.success(nodeActionRequested(t, action, name));
            await load();
        } catch (e) {
            toast.error(nodeActionFailed(t, action), { description: e?.response?.data?.error || e.message });
        } finally {
            setBusy("");
        }
    };

    if (!nodes) {
        return (
            <div data-testid={NODES.root} className="page">
                <div className="grid g3">
                    {[...Array(6)].map((_, i) => (
                        <Skeleton key={i} className="h-64 rounded-2xl bg-muted" />
                    ))}
                </div>
            </div>
        );
    }

    return (
        <div data-testid={NODES.root} className="page">
            <PageHeader
                title={t("pages:nodes.title")}
                description={t("pages:nodes.description")}
                action={<span className="text-[13px] text-ink-3">{t("pages:nodes.total", { count: nodes.length })}</span>}
            />

            {nodes.length > 0 && (
                <section aria-label={t("nav:dash.heat.title")} className="dash-card mb-5">
                    <NodeHeatmap nodes={nodes} compact />
                </section>
            )}

            {podLoadByNode(nodes).length > 0 && (
                <section className="dash-card mb-5" data-testid="chart-pod-load" aria-labelledby="pod-load-h">
                    <div className="dash-card-h">
                        <h2 id="pod-load-h">{t("pages:insight.nodes.title")}</h2>
                    </div>
                    <PodLoad nodes={nodes} />
                </section>
            )}

            <div className="grid g3">
                {nodes.map((n) => (
                    <div key={n.name} data-testid={NODES.row(n.name)} className="tile">
                        <div className="tile-h">
                            <Link to={`/nodes/${encodeURIComponent(n.name)}`} className="mono hover:underline text-ink">
                                <b>{n.name}</b>
                            </Link>
                            <StatusBadge status={n.status} />
                        </div>
                        <div className="-mt-2 mb-3.5 text-[12.5px] text-ink-3">
                            {n.role} · {n.internalIp}<CopyButton value={n.internalIp} what={t("pages:nodeDetail.copyAddress")} />
                        </div>

                        <div className="cg-node-spark" data-testid={`node-spark-${n.name}`}>
                            <span>{t("common:fields.cpu")}</span>
                            <Spark
                                values={series[n.name]}
                                width={120}
                                height={26}
                                label={(() => {
                                    const v = series[n.name] || [];
                                    return v.length > 1
                                        ? t("pages:charts.spark.aria", { name: n.name, n: v.length, min: Math.round(Math.min(...v)), max: Math.round(Math.max(...v)), last: Math.round(v[v.length - 1]) })
                                        : t("pages:charts.spark.none");
                                })()}
                            />
                            <b>{series[n.name]?.length > 1 ? `${Math.round(series[n.name][series[n.name].length - 1])} m` : t("pages:charts.spark.none")}</b>
                        </div>

                        {Number(n.allocatablePods) > 0 && (
                            <div className="ui-gauges">
                                <span className="ui-gauge-cap">
                                    <RingGauge
                                        value={Number(n.pods)}
                                        max={Number(n.allocatablePods)}
                                        size={68}
                                        stroke={7}
                                        tone={toneForPct((Number(n.pods) / Number(n.allocatablePods)) * 100)}
                                        ariaLabel={t("pages:viz.gauge", { label: t("pages:viz.podsInUse"), value: n.pods, max: n.allocatablePods })}
                                    />
                                    {t("pages:viz.podsInUse")}
                                </span>
                            </div>
                        )}

                        <div className="tile-specs c2">
                            <div>
                                <Cpu size={13} /> {t("common:fields.cpu")}
                                <b>{n.allocatableCpu}</b>
                            </div>
                            <div>
                                <MemoryStick size={13} /> {t("common:fields.memory")}
                                <b>{n.allocatableMemory}</b>
                            </div>
                            <div>
                                <Boxes size={13} /> {t("pages:nodes.specs.pods")}
                                <b>
                                    {n.pods}
                                    <small>/{n.allocatablePods}</small>
                                </b>
                            </div>
                            <div>
                                <Server size={13} /> {t("common:fields.version")}
                                <b className="truncate text-[14px]">
                                    {n.version}
                                </b>
                            </div>
                            {(n.gpu || n.allocatableGpu) && (
                                <div>
                                    <CircuitBoard size={13} /> GPU
                                    <b>
                                        {n.allocatableGpu || n.gpu}
                                        {n.gpuProduct ? <small className="block truncate font-normal text-ink-3">{n.gpuProduct}</small> : null}
                                    </b>
                                </div>
                            )}
                        </div>

                        <div className="tile-facts">
                            <div>
                                {t("pages:nodes.facts.os")}
                                <div className="mt-0.5 text-ink">{n.osImage}</div>
                            </div>
                            <div>
                                {t("pages:nodes.facts.kernel")}
                                <div className="mono mt-0.5 text-ink">
                                    {n.kernelVersion}
                                </div>
                            </div>
                            <div className="wide">
                                {t("pages:nodes.facts.runtime")}
                                <div className="mono truncate mt-0.5 text-ink">
                                    {n.containerRuntime}
                                </div>
                            </div>
                        </div>

                        <div className="tile-acts">
                            {n.status === "SchedulingDisabled" ? (
                                <button
                                    type="button"
                                    className="btn btn-line btn-sm"
                                    disabled={busy === `${n.name}:uncordon`}
                                    onClick={() => act(n.name, "uncordon", "uncordon")}
                                >
                                    <CheckCircle2 size={13} /> {t("pages:nodes.actions.uncordon")}
                                </button>
                            ) : (
                                <button
                                    type="button"
                                    className="btn btn-line btn-sm"
                                    disabled={busy === `${n.name}:cordon`}
                                    onClick={() => act(n.name, "cordon", "cordon")}
                                >
                                    <Ban size={13} /> {t("pages:nodes.actions.cordon")}
                                </button>
                            )}
                            <Link to={`/nodes/${encodeURIComponent(n.name)}?drain=1`} className="btn btn-danger btn-sm">
                                <LogOut size={13} /> {t("pages:nodes.actions.drain")}
                            </Link>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
