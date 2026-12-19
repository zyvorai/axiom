import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "@/lib/api";
import { usePageTitle } from "@/lib/pageTitle";
import StatusBadge from "@/components/StatusBadge";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowRight, Boxes, Cpu, Layers, Rocket, Server } from "lucide-react";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { OVERVIEW } from "@/constants/testIds";
import { useAlertsCount } from "@/lib/alerts";
import OverviewHealth from "@/components/OverviewHealth";
import { useTranslation } from "react-i18next";
import RingGauge from "@/components/charts/RingGauge";
import AreaTrend from "@/components/charts/AreaTrend";
import StatusDonut from "@/components/charts/StatusDonut";
import StatusBar from "@/components/charts/StatusBar";
import CountUp from "@/components/charts/CountUp";
import NodeHeatmap from "@/components/NodeHeatmap";
import OverviewGlance from "@/components/OverviewGlance";
import { relTime } from "@/lib/troubleshoot";
import "@/styles/dashboard.css";

const Integrations = lazy(() => import("@/components/Integrations"));

function SetupBanner() {
    const { t } = useTranslation();
    const [needsSetup, setNeedsSetup] = useState(false);

    useEffect(() => {
        let alive = true;
        Promise.all([api.get("/auth/providers").catch(() => ({ data: {} })), api.get("/session").catch(() => ({ data: {} }))]).then(
            ([providers, session]) => {
                if (!alive) return;
                const ssoConfigured = !!(providers.data?.oidc?.enabled || providers.data?.saml?.enabled);
                const usingDemoDefaults = session.data?.mode === "demo";
                setNeedsSetup(!ssoConfigured || usingDemoDefaults);
            }
        );
        return () => {
            alive = false;
        };
    }, []);

    if (!needsSetup) return null;

    return (
        <div className="notice">
            <Rocket size={16} />
            {t("pages:overview.setupNotice")}
            <Link to="/getting-started">
                {t("pages:overview.finishSetup")} <ArrowRight size={14} />
            </Link>
        </div>
    );
}

const WORKLOAD_TONES = {
    Healthy: "var(--dash-green)",
    Degraded: "var(--dash-amber)",
    Failed: "var(--dash-red)",
    Pending: "var(--dash-cyan)",
};
const CHANGE_TONES = {
    gitops: "var(--dash-purple)",
    helm: "var(--dash-blue)",
    rollout: "var(--dash-green)",
    config: "var(--dash-amber)",
    node: "var(--dash-red)",
    hpa: "var(--dash-cyan)",
};

const pct = (n, d) => (d > 0 ? Math.round((n / d) * 100) : 0);
const readyTone = (v) => (v >= 90 ? "var(--dash-green)" : v >= 70 ? "var(--dash-amber)" : "var(--dash-red)");

/** Polls an endpoint; failures leave the previous value (these panels are optional). */
function usePolled(path, params, ms) {
    const [data, setData] = useState(null);
    const key = JSON.stringify(params || {});
    useEffect(() => {
        let alive = true;
        const load = () =>
            api
                .get(path, { params })
                .then((r) => alive && setData(r.data))
                .catch(() => {});
        load();
        const timer = setInterval(load, ms);
        return () => {
            alive = false;
            clearInterval(timer);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- params is tracked through its serialised key
    }, [path, key, ms]);
    return data;
}

/** Fades and lifts into place the first time it scrolls into view (instantly when motion is reduced). */
function Reveal({ children, className, index = 0, now = false, ...rest }) {
    const reduced = useReducedMotion();
    const target = { opacity: 1, y: 0 };
    const transition = reduced
        ? { duration: 0 }
        : { type: "spring", stiffness: 120, damping: 20, mass: 0.9, delay: Math.min(index, 4) * 0.07 };
    return (
        <motion.div
            className={className}
            initial={reduced ? false : { opacity: 0, y: 28 }}
            {...(now ? { animate: target } : { whileInView: target, viewport: { once: true, margin: "0px 0px -8% 0px" } })}
            transition={transition}
            {...rest}
        >
            {children}
        </motion.div>
    );
}

export default function Overview() {
    const { t, i18n } = useTranslation();
    usePageTitle(t("nav:items.overview"));
    const [data, setData] = useState(null);
    const alertCount = useAlertsCount();
    const workloads = usePolled("/workloads", null, 15000);
    const changes = usePolled("/changes", { window: "24h" }, 30000);
    const nodeList = usePolled("/nodes", null, 30000);
    const podList = usePolled("/pods", null, 15000);
    const eventList = usePolled("/events", null, 30000);
    const reduced = useReducedMotion();
    const { scrollY } = useScroll();
    const ringY = useTransform(scrollY, [0, 420], [0, -34]);
    const copyY = useTransform(scrollY, [0, 420], [0, 14]);

    useEffect(() => {
        let alive = true;
        const load = () =>
            api.get("/overview").then((o) => {
                if (alive) setData(o.data);
            });
        load();
        const timer = setInterval(load, 6000);
        return () => {
            alive = false;
            clearInterval(timer);
        };
    }, []);

    const workloadSegments = useMemo(() => {
        if (!Array.isArray(workloads)) return null;
        const counts = {};
        workloads.forEach((w) => {
            counts[w.status] = (counts[w.status] || 0) + 1;
        });
        return Object.entries(counts)
            .sort((a, b) => b[1] - a[1])
            .map(([status, value]) => ({
                key: status,
                value,
                label: t(`common:status.${status}`, { defaultValue: status }),
                tone: WORKLOAD_TONES[status] || "var(--dash-muted)",
            }));
    }, [workloads, t]);

    if (!data) {
        return (
            <div data-testid={OVERVIEW.root} className="page dash" aria-busy="true">
                <div className="dash-hero">
                    <div>
                        <Skeleton className="h-16 w-72 max-w-full rounded-2xl bg-muted" />
                        <Skeleton className="mt-4 h-5 w-64 max-w-full rounded bg-muted" />
                    </div>
                    <Skeleton className="h-40 w-40 rounded-full bg-muted" />
                </div>
                <div className="dash-tiles">
                    {[...Array(4)].map((_, i) => (
                        <Skeleton key={i} className="h-36 rounded-3xl bg-muted" />
                    ))}
                </div>
            </div>
        );
    }

    const points = data.utilization || [];
    const cpuPoints = points.map((u) => ({ at: u.at, v: u.cpu }));
    const memPoints = points.map((u) => ({ at: u.at, v: u.memory }));
    const timeOf = (at) => {
        const d = new Date(at);
        return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString(i18n.language, { hour: "2-digit", minute: "2-digit" });
    };
    const peak = (arr) => (arr.length ? Math.round(Math.max(...arr.map((p) => p.v))) : 0);
    const storagePct = pct(data.storageUsedBytes, data.storageCapacityBytes);

    const total = data.nodes + data.pods + data.vms;
    const ready = data.readyNodes + data.runningPods + data.readyVms;
    const readyPct = total > 0 ? Math.round((ready / total) * 100) : 0;
    const healthyWorkloads = Array.isArray(workloads) ? workloads.filter((w) => w.status === "Healthy").length : null;

    const tiles = [
        { key: "nodes", icon: Server, tint: "var(--dash-blue)", label: t("pages:overview.metrics.nodes"), value: data.readyNodes, of: data.nodes, fill: pct(data.readyNodes, data.nodes) },
        { key: "pods", icon: Boxes, tint: "var(--dash-green)", label: t("pages:overview.metrics.pods"), value: data.runningPods, of: data.pods, fill: pct(data.runningPods, data.pods) },
        {
            key: "workloads",
            icon: Layers,
            tint: "var(--dash-purple)",
            label: t("pages:overview.metrics.workloads"),
            value: data.workloads,
            fill: healthyWorkloads != null && workloads.length ? pct(healthyWorkloads, workloads.length) : null,
        },
        { key: "vms", icon: Cpu, tint: "var(--dash-cyan)", label: t("pages:overview.metrics.vms"), value: data.readyVms, of: data.vms, fill: pct(data.readyVms, data.vms) },
    ];

    const trends = [
        { id: "cpu", label: t("common:fields.cpu"), now: Math.round(data.cpuPercent), pts: cpuPoints, tone: "var(--dash-blue)" },
        { id: "memory", label: t("common:fields.memory"), now: Math.round(data.memoryPercent), pts: memPoints, tone: "var(--dash-purple)" },
    ];

    const recent = (changes?.changes || []).slice(0, 5);
    const ready2 = (a, b) => [
        { key: "ok", label: a.label, value: a.value, tone: "var(--dash-green)" },
        { key: "other", label: b.label, value: b.value, tone: "var(--dash-amber)" },
    ];

    return (
        <div data-testid={OVERVIEW.root} className="page dash">
            <SetupBanner />

            <Reveal now className="dash-hero">
                <motion.div style={reduced ? undefined : { y: copyY }}>
                    <div className="eyebrow">{data.region}</div>
                    <h1>{data.cluster}</h1>
                    <p className="lede">{t("pages:overview.tagline")}</p>
                    <div className="acts">
                        <StatusBadge status={data.health} />
                        <Link to="/workloads" className="btn btn-fill btn-lg">
                            {t("pages:overview.exploreWorkloads")} <ArrowRight size={16} />
                        </Link>
                        <Link to="/nodes" className="btn btn-line btn-lg">
                            {t("pages:overview.viewNodes")}
                        </Link>
                    </div>
                </motion.div>
                {total > 0 && (
                    <motion.div className="dash-hero-ring" style={reduced ? undefined : { y: ringY }}>
                        <RingGauge value={readyPct} tone={readyTone(readyPct)} label={t("nav:dash.readyAria", { pct: readyPct })}>
                            <b>
                                <CountUp value={readyPct} />
                                <small>%</small>
                            </b>
                            <span>{t("nav:dash.ready")}</span>
                        </RingGauge>
                        <p className="cap">{t("nav:dash.readyCaption", { ready, total })}</p>
                    </motion.div>
                )}
            </Reveal>

            <div className="dash-tiles">
                {tiles.map((c, i) => (
                    <Reveal key={c.key} index={i} className="dash-card dash-tile" style={{ "--tint": c.tint }} data-testid={OVERVIEW.metric(c.key)}>
                        <span className="ico" aria-hidden="true">
                            <c.icon size={18} strokeWidth={2} />
                        </span>
                        <b>
                            <CountUp value={c.value} />
                            {c.of != null && <small>/{c.of}</small>}
                        </b>
                        <span>{c.label}</span>
                        {c.fill != null && (
                            <div className="bar-mini" aria-hidden="true">
                                <motion.i
                                    initial={reduced ? false : { width: 0 }}
                                    whileInView={{ width: `${c.fill}%` }}
                                    viewport={{ once: true }}
                                    transition={{ duration: reduced ? 0 : 0.9, delay: reduced ? 0 : 0.2 + i * 0.06, ease: [0.28, 0.11, 0.32, 1] }}
                                />
                            </div>
                        )}
                    </Reveal>
                ))}
            </div>

            <div className="dash-grid two">
                {trends.map((tr, i) => (
                    <Reveal key={tr.id} index={i} className="dash-card">
                        <div className="dash-card-h">
                            <h3>{tr.label}</h3>
                        </div>
                        <div className="dash-trend-now">
                            <b>
                                <CountUp value={tr.now} />
                                <small>%</small>
                            </b>
                            {tr.pts.length > 1 && <span>{t("nav:dash.peak", { value: peak(tr.pts) })}</span>}
                        </div>
                        {tr.pts.length > 1 ? (
                            <>
                                <AreaTrend
                                    points={tr.pts}
                                    tone={tr.tone}
                                    label={t("nav:dash.trendAria", { name: tr.label })}
                                    formatTime={timeOf}
                                />
                                <div className="dash-trend-axis" aria-hidden="true">
                                    <span>{timeOf(tr.pts[0].at)}</span>
                                    <span>{timeOf(tr.pts[tr.pts.length - 1].at)}</span>
                                </div>
                            </>
                        ) : (
                            <div className="dash-empty">{t("nav:dash.noHistory")}</div>
                        )}
                    </Reveal>
                ))}
            </div>

            <div className="dash-grid three">
                <Reveal index={0} className="dash-card">
                    <div className="dash-card-h">
                        <h3>{t("nav:dash.workloadStatus")}</h3>
                        <Link to="/workloads">{t("nav:dash.viewAll")}</Link>
                    </div>
                    {workloadSegments ? (
                        <StatusDonut
                            segments={workloadSegments}
                            total={workloads.length}
                            totalLabel={t("pages:overview.metrics.workloads")}
                            label={t("nav:dash.workloadStatus")}
                        />
                    ) : (
                        <Skeleton className="mx-auto h-40 w-40 rounded-full bg-muted" />
                    )}
                </Reveal>

                <Reveal index={1} className="dash-card">
                    <div className="dash-card-h">
                        <h3>{t("nav:dash.capacity")}</h3>
                    </div>
                    <div className="dash-sbars">
                        <StatusBar
                            title={t("nav:dash.nodes")}
                            caption={`${data.readyNodes}/${data.nodes}`}
                            segments={ready2(
                                { label: t("common:status.Ready"), value: data.readyNodes },
                                { label: t("nav:dash.notReady"), value: Math.max(0, data.nodes - data.readyNodes) }
                            )}
                        />
                        <StatusBar
                            title={t("nav:dash.pods")}
                            caption={`${data.runningPods}/${data.pods}`}
                            segments={ready2(
                                { label: t("common:status.Running"), value: data.runningPods },
                                { label: t("nav:dash.otherPods"), value: Math.max(0, data.pods - data.runningPods) }
                            )}
                        />
                        {data.vms > 0 && (
                            <StatusBar
                                title={t("nav:dash.vms")}
                                caption={`${data.readyVms}/${data.vms}`}
                                segments={ready2(
                                    { label: t("common:status.Running"), value: data.readyVms },
                                    { label: t("nav:dash.otherPods"), value: Math.max(0, data.vms - data.readyVms) }
                                )}
                            />
                        )}
                    </div>
                    {data.storageCapacityBytes > 0 && (
                        <div className="dash-storage">
                            <RingGauge
                                value={storagePct}
                                size={72}
                                stroke={8}
                                tone={storagePct > 80 ? "var(--dash-amber)" : "var(--dash-blue)"}
                                label={t("nav:dash.storageAria", { pct: storagePct })}
                            >
                                <b style={{ fontSize: 17 }}>{storagePct}%</b>
                            </RingGauge>
                            <p>
                                <b>{t("pages:overview.utilization.storage")}</b>
                                {t("pages:overview.storageProvisioned", { used: data.storageUsedTb, capacity: data.storageCapacityTb })}
                            </p>
                        </div>
                    )}
                </Reveal>

                <Reveal index={2} className="dash-card">
                    <div className="dash-card-h">
                        <h3>{t("pages:recentChanges.title")}</h3>
                        <Link to="/timeline">{t("nav:dash.timeline")}</Link>
                    </div>
                    {recent.length === 0 ? (
                        <div className="dash-empty">{t("pages:recentChanges.empty")}</div>
                    ) : (
                        <ul className="dash-feed">
                            {recent.map((c, i) => (
                                <li key={`${c.time}-${i}`} style={{ "--tint": CHANGE_TONES[c.source] || "var(--dash-muted)" }}>
                                    <i aria-hidden="true" />
                                    <div>
                                        <p>{c.summary}</p>
                                        <small>
                                            {t(`pages:recentChanges.sources.${c.source}`, { defaultValue: c.source })} · {relTime(c.time)}
                                        </small>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </Reveal>
            </div>

            <OverviewGlance overview={data} pods={podList} events={eventList} nodes={nodeList} />

            {Array.isArray(nodeList) && nodeList.length > 0 && (
                <Reveal className="dash-sec" data-testid="overview-node-heatmap">
                    <div className="dash-sec-h">
                        <h2>{t("nav:dash.heat.title")}</h2>
                        <p>{t("nav:dash.heat.description")}</p>
                    </div>
                    <div className="dash-card">
                        <NodeHeatmap nodes={nodeList} />
                    </div>
                </Reveal>
            )}

            <Reveal className="dash-sec">
                <OverviewHealth />
            </Reveal>

            <Reveal className="dash-sec">
                <Suspense fallback={null}>
                    <Integrations />
                </Suspense>
            </Reveal>

            <Reveal className="dash-sec">
                <div className="dash-sec-h">
                    <h2>{t("pages:overview.informed.title")}</h2>
                    <p>{t("pages:overview.informed.description")}</p>
                </div>
                <div className="dash-cta">
                    <Link to="/alerts">
                        <b>
                            {t("pages:overview.cards.alerts")}
                            {alertCount > 0 ? ` · ${alertCount}` : ""} <ArrowRight size={18} />
                        </b>
                        <span>{t("pages:overview.cards.alertsText")}</span>
                    </Link>
                    <Link to="/events">
                        <b>
                            {t("pages:overview.cards.events")} <ArrowRight size={18} />
                        </b>
                        <span>{t("pages:overview.cards.eventsText")}</span>
                    </Link>
                    <Link to="/logs">
                        <b>
                            {t("pages:overview.cards.logs")} <ArrowRight size={18} />
                        </b>
                        <span>{t("pages:overview.cards.logsText")}</span>
                    </Link>
                </div>
            </Reveal>
        </div>
    );
}
