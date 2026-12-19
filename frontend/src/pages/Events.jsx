import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "@/lib/api";
import GlassCard from "@/components/GlassCard";
import PageHeader from "@/components/PageHeader";
import StatusBadge from "@/components/StatusBadge";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDistanceToNowStrict } from "date-fns";
import { EVENTS, TIMELINE, AI } from "@/constants/testIds";
import { ExplainWithAiButton } from "@/components/AiAssistantDrawer";
import { RunAgentButton } from "@/components/RunAgentButton";
import { canExplainEvent } from "@/lib/ai";
import { resourceHref } from "@/lib/resourceHref";
import SearchBox from "@/components/SearchBox";
import NamespaceFilter from "@/components/NamespaceFilter";
import SavedViews from "@/components/SavedViews";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useUrlState } from "@/lib/urlState";
import { useNamespaceFilter } from "@/lib/namespace";
import { History } from "lucide-react";
import { timelineHref } from "@/lib/troubleshoot";
import { useTranslation } from "react-i18next";
import { dateFnsLocale } from "@/lib/i18n";
import { EmptyState, StatStrip, StatusBar, BucketBars } from "@/components/Viz";

function relTime(iso) {
    try {
        return formatDistanceToNowStrict(new Date(iso), { addSuffix: true, locale: dateFnsLocale() });
    } catch {
        return iso;
    }
}

export default function Events() {
    const { t } = useTranslation();
    const [events, setEvents] = useState(null);
    const [q, setQ] = useUrlState("q", "");
    const [type, setType] = useUrlState("type", "all");
    const [ns, setNs, knownNamespaces, globalNs] = useNamespaceFilter();

    useEffect(() => {
        let alive = true;
        const load = () => api.get("/events").then((r) => alive && setEvents(r.data));
        load();
        const timer = setInterval(load, 8000);
        return () => {
            alive = false;
            clearInterval(timer);
        };
    }, []);

    const rows = useMemo(() => {
        const needle = q.toLowerCase();
        return (events || []).filter(
            (e) =>
                (ns === "all" || e.namespace === ns) &&
                (type === "all" || e.type === type) &&
                (needle === "" ||
                    [e.reason, e.message, e.object].some((f) => String(f || "").toLowerCase().includes(needle)))
        );
    }, [events, q, ns, type]);
    const namespaces = useMemo(
        () => [...new Set([...knownNamespaces, ...(events || []).map((e) => e.namespace).filter(Boolean)])].sort(),
        [knownNamespaces, events]
    );

    const strip = useMemo(() => {
        if (rows.length === 0) return null;
        const warn = rows.filter((e) => e.type === "Warning").length;
        const times = rows.map((e) => new Date(e.time).getTime()).filter((n) => Number.isFinite(n));
        const lo = Math.min(...times);
        const span = Math.max(...times) - lo;
        const N = 12;
        const buckets = Array.from({ length: N }, (_, i) => ({ key: i, w: 0, n: 0 }));
        for (const e of rows) {
            const ms = new Date(e.time).getTime();
            if (!Number.isFinite(ms)) continue;
            const b = buckets[span > 0 ? Math.min(N - 1, Math.floor(((ms - lo) / span) * N)) : N - 1];
            if (e.type === "Warning") b.w += 1;
            else b.n += 1;
        }
        return {
            warn,
            normal: rows.length - warn,
            objects: new Set(rows.map((e) => `${e.namespace}/${e.object}`)).size,
            buckets: times.length ? buckets : null,
            oldest: times.length ? new Date(lo).toISOString() : null,
        };
    }, [rows]);

    if (!events) {
        return (
            <div data-testid={EVENTS.root} className="page">
                <Skeleton className="h-8 w-64 rounded-lg bg-muted" />
                <Skeleton className="h-[70vh] rounded-2xl bg-muted" />
            </div>
        );
    }

    return (
        <div data-testid={EVENTS.root} className="page">
            <PageHeader
                title={t("pages:events.title")}
                description={t("pages:events.description")}
                tools={
                    <>
                        <SearchBox placeholder={t("pages:events.search")} value={q} onChange={setQ} />
                        <NamespaceFilter value={ns} onChange={setNs} namespaces={namespaces} />
                        <Select value={type} onValueChange={setType}>
                            <SelectTrigger aria-label={t("pages:events.filterType")} className="w-[150px] bg-muted/30">
                                <SelectValue placeholder={t("common:fields.type")} />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">{t("pages:events.allTypes")}</SelectItem>
                                <SelectItem value="Warning">{t("common:status.Warning")}</SelectItem>
                                <SelectItem value="Normal">{t("common:status.Normal")}</SelectItem>
                            </SelectContent>
                        </Select>
                        <SavedViews
                            pageKey="events"
                            filters={{ q, ns, type }}
                            onApply={(f) => {
                                setQ(f.q ?? "");
                                setNs(f.ns ?? globalNs);
                                setType(f.type ?? "all");
                            }}
                        />
                    </>
                }
                action={
                    <Link to="/timeline" data-testid={TIMELINE.eventsLink} className="btn btn-line">
                        <History size={15} /> {t("pages:events.openTimeline")}
                    </Link>
                }
            />

            {strip && (
                <StatStrip
                    ariaLabel={t("pages:strip.events.aria")}
                    stats={[
                        { key: "t", label: t("pages:strip.events.total"), value: rows.length },
                        { key: "w", label: t("pages:strip.events.warnings"), value: strip.warn },
                        { key: "o", label: t("pages:strip.events.objects"), value: strip.objects },
                    ]}
                >
                    {strip.buckets && (
                        <BucketBars
                            buckets={strip.buckets.map((b) => ({
                                key: b.key,
                                title: `${t("common:status.Warning")} ${b.w}, ${t("common:status.Normal")} ${b.n}`,
                                segments: [
                                    { key: "w", value: b.w, tone: "orange" },
                                    { key: "n", value: b.n, tone: "green" },
                                ],
                            }))}
                            startLabel={relTime(strip.oldest)}
                            endLabel={t("pages:strip.events.now")}
                            ariaLabel={t("pages:strip.events.chart", { warning: strip.warn, normal: strip.normal })}
                        />
                    )}
                    <StatusBar
                        thin
                        ariaLabel={t("pages:strip.events.total")}
                        segments={[
                            { key: "w", label: t("common:status.Warning"), value: strip.warn, tone: "orange" },
                            { key: "n", label: t("common:status.Normal"), value: strip.normal, tone: "green" },
                        ]}
                    />
                </StatStrip>
            )}

            <GlassCard className="overflow-hidden p-0">
                <div className="max-h-[70vh] overflow-y-auto scrollbar-thin overflow-x-auto" tabIndex={0} role="region" aria-label={t("pages:events.title")}>
                    <table className="tbl">
                        <thead>
                            <tr>
                                <th>{t("common:fields.type")}</th>
                                <th>{t("common:fields.reason")}</th>
                                <th>{t("common:fields.message")}</th>
                                <th>{t("common:fields.object")}</th>
                                <th>{t("common:fields.count")}</th>
                                <th>{t("common:fields.age")}</th>
                                <th><span className="sr-only">{t("common:fields.actions")}</span></th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((e, i) => {
                                const href = resourceHref(e.namespace, e.object);
                                return (
                                    <tr key={i} data-testid={EVENTS.row(i)}>
                                        <td>
                                            <StatusBadge status={e.type} />
                                        </td>
                                        <td className="mono">{e.reason}</td>
                                        <td>{e.message}</td>
                                        <td className="mono">
                                            {href ? (
                                                <Link to={href} className="text-tone-link hover:underline">
                                                    {e.namespace}/{e.object}
                                                </Link>
                                            ) : (
                                                `${e.namespace}/${e.object}`
                                            )}{" "}
                                            <Link
                                                to={timelineHref({ namespace: e.namespace, object: e.object })}
                                                aria-label={t("pages:events.whatChangedFor", { object: e.object })}
                                                title={t("pages:events.whatChanged")}
                                                className="text-ink-3 hover:text-ink"
                                            >
                                                <History size={12} className="inline" aria-hidden="true" />
                                            </Link>
                                        </td>
                                        <td className="num">×{e.count}</td>
                                        <td className="mono num">{relTime(e.time)}</td>
                                        <td>
                                            {canExplainEvent(e) && (
                                                <div className="flex flex-wrap gap-1">
                                                    <ExplainWithAiButton
                                                        testId={AI.explainEvent(i)}
                                                        target={{ namespace: e.namespace, kind: "event", name: e.object, reason: e.reason, label: `${e.reason}: ${e.namespace}/${e.object}` }}
                                                    />
                                                    <RunAgentButton target={{ namespace: e.namespace, kind: "event", name: e.object, reason: e.reason, label: `${e.reason}: ${e.namespace}/${e.object}` }} />
                                                </div>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                            {rows.length === 0 && (
                                <tr>
                                    <td colSpan={7}>
                                        <div className="empty"><EmptyState
                                            art={events.length ? "search" : "clock"}
                                            action={events.length && q ? <button type="button" className="btn btn-line btn-sm" onClick={() => setQ("")}>{t("common:ui.empty.clearSearch")}</button> : undefined}
                                        >{events.length ? t("pages:events.noMatches") : t("pages:events.empty")}</EmptyState></div>
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </GlassCard>
        </div>
    );
}
