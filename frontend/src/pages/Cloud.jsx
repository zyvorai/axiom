import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Trans, useTranslation } from "react-i18next";
import { FlaskConical } from "lucide-react";
import { api } from "@/lib/api";
import PageHeader from "@/components/PageHeader";
import { EmptyState } from "@/components/Viz";
import { Skeleton } from "@/components/ui/skeleton";
import HBars from "@/components/charts/HBars";
import { CLOUD } from "@/constants/testIds";
import { resourceHref } from "@/lib/resourceHref";
import { capacityRows, cloudTotals, coverageGaps, instanceRows, providerName, providerRows, summarize, zoneRows } from "@/lib/cloudData.mjs";

const POLL_MS = 30000;

/** A card with a heading, a one-line lead and room for a chart or table. */
function Section({ title, lead, children, testId }) {
    return (
        <section className="mt-6" data-testid={testId}>
            <div className="section-h">
                <h2>{title}</h2>
                {lead ? <p>{lead}</p> : null}
            </div>
            {children}
        </section>
    );
}

/** A table in the usual scroll region; TableTools hides the least important columns to fit. */
function Table({ label, testId, head, children }) {
    return (
        <div className="card overflow-hidden p-0" data-testid={testId}>
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={label}>
                <table className="tbl">
                    <thead>
                        <tr>
                            {head.map((h) => (
                                <th key={h.key} {...(h.keep ? { "data-keep": "" } : {})} className={h.num ? "num" : undefined}>
                                    {h.label}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>{children}</tbody>
                </table>
            </div>
        </div>
    );
}

/** A chart in a card: title, a visible one-line text summary, then the bars. */
function ChartCard({ title, summary, testId, children }) {
    return (
        <div className="card" data-testid={testId}>
            <p className="text-sm font-semibold">{title}</p>
            <p className="cg-sub">{summary}</p>
            {children}
        </div>
    );
}

export default function Cloud() {
    const { t } = useTranslation();
    const [view, setView] = useState(null);
    const [failed, setFailed] = useState(false);

    const load = useCallback(() => {
        let alive = true;
        api
            .get("/cloud")
            .then((r) => {
                if (alive) {
                    setView(r.data);
                    setFailed(false);
                }
            })
            .catch(() => alive && setFailed(true));
        return () => {
            alive = false;
        };
    }, []);
    useEffect(() => {
        const stop = load();
        const timer = setInterval(load, POLL_MS);
        return () => {
            stop();
            clearInterval(timer);
        };
    }, [load]);

    const fallbacks = useMemo(() => ({ onprem: t("pages:cloud.provider.onprem"), unknown: t("pages:cloud.provider.unknown") }), [t]);
    const name = useCallback((id) => providerName(view, id, fallbacks), [view, fallbacks]);

    if (!view) {
        return (
            <div data-testid={CLOUD.root} className="page" aria-busy={!failed}>
                <PageHeader title={t("pages:cloud.title")} description={t("pages:cloud.description")} />
                {failed ? (
                    <EmptyState art="cluster" title={t("pages:cloud.loadFailed")} />
                ) : (
                    <>
                        <Skeleton className="h-28 rounded-2xl bg-muted" />
                        <Skeleton className="mt-4 h-64 rounded-2xl bg-muted" />
                    </>
                )}
            </div>
        );
    }

    const header = <PageHeader title={t("pages:cloud.title")} description={t("pages:cloud.description")} />;
    const sample = view.sample ? (
        <div className="notice mb-3.5" data-testid={CLOUD.sample}>
            <FlaskConical size={16} aria-hidden="true" />
            <span>{t("pages:cloud.sample")}</span>
        </div>
    ) : null;

    if (!view.available) {
        const c = view.coverage || {};
        return (
            <div data-testid={CLOUD.root} className="page">
                {header}
                {sample}
                <div className="card" data-testid={CLOUD.empty}>
                    <EmptyState art="cluster" title={t("pages:cloud.empty.title")}>
                        {view.note === "no-nodes" ? t("pages:cloud.empty.noNodes") : t("pages:cloud.empty.none")}
                    </EmptyState>
                    {view.note !== "no-nodes" && (
                        <p className="cg-sub text-center" data-testid={CLOUD.coverage}>
                            {t("pages:cloud.empty.coverage", { nodes: c.nodes, providerId: c.providerId, zone: c.zone, instanceType: c.instanceType, pool: c.pool })}
                        </p>
                    )}
                </div>
                <Billing />
            </div>
        );
    }

    const totals = cloudTotals(view);
    const gaps = coverageGaps(view);
    const cap = view.capacity;
    const providerLabel = (id) => name(id);

    const provRows = providerRows(view, fallbacks, (n, nodes, ready) => t("pages:cloud.providers.tip", { name: n, nodes, ready }));
    const zRows = zoneRows(view, fallbacks, {
        noZone: t("pages:cloud.zones.noZone"),
        tip: (zone, provider, nodes, pods) => t("pages:cloud.zones.tip", { zone, provider, nodes, pods }),
    });
    const capRows = capacityRows(view, { spot: t("pages:cloud.capacity.spot"), onDemand: t("pages:cloud.capacity.onDemand"), unlabelled: t("pages:cloud.capacity.unlabelled") });
    const instRows = instanceRows(view, providerLabel, (count) => t("pages:cloud.instances.other", { count }));
    const capSummary = t("pages:cloud.capacity.summary", { spot: cap.spot, pct: cap.spotPercent, onDemand: cap.onDemand, unlabelled: cap.unlabelled, total: cap.cloudNodes });

    return (
        <div data-testid={CLOUD.root} className="page">
            {header}
            {sample}

            <div className="stats" data-testid={CLOUD.stats} role="group" aria-label={t("pages:cloud.stats.aria")}>
                {[
                    ["providers", totals.providers],
                    ["regions", totals.regions],
                    ["zones", totals.zones],
                    ["nodes", totals.nodes],
                    ["spot", `${totals.spotPercent}%`],
                ].map(([k, v]) => (
                    <div className="stat" key={k} data-testid={CLOUD.stat(k)}>
                        <b>{v}</b>
                        <span>{t(`pages:cloud.stats.${k}`)}</span>
                    </div>
                ))}
            </div>
            {gaps.length > 0 && (
                <p className="cg-sub mt-3" data-testid={CLOUD.coverage}>
                    {t("pages:cloud.gaps", { nodes: view.coverage.nodes, missing: gaps.map((g) => t(`pages:cloud.gap.${g}`)).join(", ") })}
                </p>
            )}

            <Section title={t("pages:cloud.places.title")} lead={t("pages:cloud.places.lead")}>
                <div className="grid g2">
                    <ChartCard title={t("pages:cloud.providers.title")} summary={summarize(provRows)} testId={CLOUD.chartProviders}>
                        <HBars focusable rows={provRows} ariaLabel={t("pages:cloud.providers.aria", { summary: summarize(provRows) })} />
                    </ChartCard>
                    <ChartCard title={t("pages:cloud.zones.title")} summary={summarize(zRows, 4)} testId={CLOUD.chartZones}>
                        <HBars focusable rows={zRows} ariaLabel={t("pages:cloud.zones.aria", { summary: summarize(zRows, 12) })} />
                    </ChartCard>
                </div>
                <div className="mt-3.5" />
                <Table
                    label={t("pages:cloud.zones.table")}
                    testId={CLOUD.zonesTable}
                    head={[
                        { key: "provider", label: t("pages:cloud.columns.provider"), keep: true },
                        { key: "region", label: t("pages:cloud.columns.region") },
                        { key: "zone", label: t("pages:cloud.columns.zone"), keep: true },
                        { key: "nodes", label: t("pages:cloud.columns.nodes"), num: true },
                        { key: "pods", label: t("pages:cloud.columns.pods"), num: true },
                        { key: "volumes", label: t("pages:cloud.columns.volumes"), num: true },
                    ]}
                >
                    {view.zones.map((z) => (
                        <tr key={`${z.provider}|${z.region}|${z.zone}`}>
                            <td className="name">
                                {name(z.provider)}
                                {view.providers.find((p) => p.id === z.provider)?.inferred ? <span className="pill soft ml-2">{t("pages:cloud.provider.inferred")}</span> : null}
                            </td>
                            <td className="mono">{z.region || "—"}</td>
                            <td className="mono">{z.zone || t("pages:cloud.zones.noZone")}</td>
                            <td className="num">{z.nodes}</td>
                            <td className="num">{z.pods}</td>
                            <td className="num">{z.volumes}</td>
                        </tr>
                    ))}
                </Table>
            </Section>

            <Section title={t("pages:cloud.pools.title")} lead={t("pages:cloud.pools.lead")}>
                <div className="grid g2">
                    <ChartCard title={t("pages:cloud.capacity.title")} summary={capSummary} testId={CLOUD.chartCapacity}>
                        <HBars focusable rows={capRows} ariaLabel={t("pages:cloud.capacity.aria", { summary: capSummary })} />
                    </ChartCard>
                    <ChartCard title={t("pages:cloud.instances.title")} summary={summarize(instRows, 4) || t("pages:cloud.instances.none")} testId={CLOUD.chartInstances}>
                        {instRows.length > 0 ? (
                            <HBars focusable rows={instRows} ariaLabel={t("pages:cloud.instances.aria", { summary: summarize(instRows, 12) })} />
                        ) : null}
                    </ChartCard>
                </div>
                <div className="mt-3.5" />
                <Table
                    label={t("pages:cloud.pools.table")}
                    testId={CLOUD.poolsTable}
                    head={[
                        { key: "pool", label: t("pages:cloud.columns.pool"), keep: true },
                        { key: "provider", label: t("pages:cloud.columns.provider") },
                        { key: "nodes", label: t("pages:cloud.columns.nodes"), num: true, keep: true },
                        { key: "spot", label: t("pages:cloud.capacity.spot"), num: true },
                        { key: "onDemand", label: t("pages:cloud.capacity.onDemand"), num: true },
                        { key: "types", label: t("pages:cloud.columns.instanceTypes") },
                        { key: "zones", label: t("pages:cloud.columns.zones") },
                    ]}
                >
                    {view.pools.map((p) => (
                        <tr key={`${p.provider}|${p.name}`}>
                            <td className="name" title={p.label || undefined}>
                                {p.name || <span className="text-ink-3">{t("pages:cloud.pools.noPool")}</span>}
                            </td>
                            <td>{name(p.provider)}</td>
                            <td className="num">{p.nodes}</td>
                            <td className="num">{p.provider === "onprem" || p.provider === "unknown" ? "—" : p.spot}</td>
                            <td className="num">{p.provider === "onprem" || p.provider === "unknown" ? "—" : p.onDemand}</td>
                            <td className="mono">{p.instanceTypes.map((i) => `${i.name} ×${i.count}`).join(", ") || "—"}</td>
                            <td className="mono">{p.zones.map((z) => z.name).join(", ") || "—"}</td>
                        </tr>
                    ))}
                </Table>
            </Section>

            <Section title={t("pages:cloud.storage.title")} lead={t("pages:cloud.storage.lead")}>
                {view.storage.length === 0 ? (
                    <div className="card">
                        <EmptyState art="box" compact>
                            {t("pages:cloud.storage.empty")}
                        </EmptyState>
                    </div>
                ) : (
                    <Table
                        label={t("pages:cloud.storage.table")}
                        testId={CLOUD.storageTable}
                        head={[
                            { key: "driver", label: t("pages:cloud.columns.driver"), keep: true },
                            { key: "provider", label: t("pages:cloud.columns.provider") },
                            { key: "classes", label: t("pages:cloud.columns.classes") },
                            { key: "volumes", label: t("pages:cloud.columns.volumes"), num: true, keep: true },
                            { key: "zones", label: t("pages:cloud.columns.zones") },
                        ]}
                    >
                        {view.storage.map((s) => (
                            <tr key={s.driver}>
                                <td className="name mono">{s.driver}</td>
                                <td>{s.provider === "selfmanaged" ? t("pages:cloud.provider.onprem") : s.provider === "other" ? t("pages:cloud.storage.other") : name(s.provider)}</td>
                                <td className="mono">{s.classes.join(", ") || "—"}</td>
                                <td className="num">{s.volumes}</td>
                                <td className="mono">{s.zones.join(", ") || t("pages:cloud.storage.notZonal")}</td>
                            </tr>
                        ))}
                    </Table>
                )}
            </Section>

            <Section title={t("pages:cloud.single.title")} lead={t("pages:cloud.single.lead")} testId={CLOUD.singleZone}>
                {view.zoneCount < 2 ? (
                    <div className="card" data-testid={CLOUD.singleZoneEmpty}>
                        <EmptyState art="cluster" compact>
                            {t("pages:cloud.single.needsZones", { count: view.zoneCount })}
                        </EmptyState>
                    </div>
                ) : view.singleZone.length === 0 ? (
                    <div className="card" data-testid={CLOUD.singleZoneEmpty}>
                        <EmptyState art="check" compact>
                            {t("pages:cloud.single.none")}
                        </EmptyState>
                    </div>
                ) : (
                    <Table
                        label={t("pages:cloud.single.table")}
                        head={[
                            { key: "workload", label: t("pages:cloud.columns.workload"), keep: true },
                            { key: "kind", label: t("pages:cloud.columns.kind") },
                            { key: "replicas", label: t("pages:cloud.columns.replicas"), num: true },
                            { key: "zone", label: t("pages:cloud.columns.zone"), keep: true },
                            { key: "why", label: t("pages:cloud.columns.why") },
                        ]}
                    >
                        {view.singleZone.map((w) => (
                            <tr key={`${w.namespace}/${w.name}`} data-testid={CLOUD.singleZoneRow(w.namespace, w.name)}>
                                <td className="name">
                                    <Link to={resourceHref(w.namespace, `${w.kind}/${w.name}`) || "/workloads"} className="text-tone-link">
                                        {w.namespace}/{w.name}
                                    </Link>
                                </td>
                                <td>{w.kind}</td>
                                <td className="num">{w.replicas}</td>
                                <td className="mono">
                                    {w.zone} <span className="text-ink-3">({name(w.provider)})</span>
                                </td>
                                <td>{w.pinnedByVolume ? t("pages:cloud.single.pinned") : t("pages:cloud.single.free")}</td>
                            </tr>
                        ))}
                    </Table>
                )}
            </Section>

            <Section title={t("pages:cloud.hints.title")} lead={t("pages:cloud.hints.lead")} testId={CLOUD.volumeHints}>
                {view.volumeHints.length === 0 ? (
                    <div className="card" data-testid={CLOUD.volumeHintsEmpty}>
                        <EmptyState art="check" compact>
                            {t("pages:cloud.hints.none")}
                        </EmptyState>
                    </div>
                ) : (
                    <Table
                        label={t("pages:cloud.hints.table")}
                        head={[
                            { key: "volume", label: t("pages:cloud.columns.volume"), keep: true },
                            { key: "finding", label: t("pages:cloud.columns.finding"), keep: true },
                            { key: "zone", label: t("pages:cloud.columns.volumeZone") },
                            { key: "claim", label: t("pages:cloud.columns.claim") },
                            { key: "pods", label: t("pages:cloud.columns.podsInOtherZone") },
                        ]}
                    >
                        {view.volumeHints.map((h) => (
                            <tr key={h.volume} data-testid={CLOUD.volumeHintRow(h.volume)}>
                                <td className="name mono">{h.volume}</td>
                                <td>{t(h.kind === "zone-mismatch" ? "pages:cloud.hints.mismatch" : "pages:cloud.hints.withoutNodes")}</td>
                                <td className="mono">{h.volumeZone}</td>
                                <td className="mono">{h.claim || "—"}</td>
                                <td className="mono">{(h.pods || []).join(", ") || "—"}</td>
                            </tr>
                        ))}
                    </Table>
                )}
            </Section>

            <Billing />
        </div>
    );
}

/** Prices are out of scope here: point at the Cost page and the experimental invoice sources. */
function Billing() {
    return (
        <p className="cg-sub mt-6" data-testid={CLOUD.billing}>
            <Trans i18nKey="pages:cloud.billing" components={{ cost: <Link to="/ops/cost" className="text-tone-link" />, settings: <Link to="/settings" className="text-tone-link" /> }} />
        </p>
    );
}
