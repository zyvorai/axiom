import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "@/lib/api";
import CopyButton from "@/components/CopyButton";
import GlassCard from "@/components/GlassCard";
import DetailHeader from "@/components/DetailHeader";
import SpecTable from "@/components/SpecTable";
import StatusBadge from "@/components/StatusBadge";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Network } from "lucide-react";
import { useTranslation, Trans } from "react-i18next";
import { EmptyState } from "@/components/Viz";

function labelsMatch(podLabels, selector) {
    if (!selector || !Object.keys(selector).length) return false;
    for (const [k, v] of Object.entries(selector)) {
        if ((podLabels || {})[k] !== v) return false;
    }
    return true;
}

export default function ServiceDetail() {
    const { t } = useTranslation();
    const { namespace, name } = useParams();
    const navigate = useNavigate();
    const ns = decodeURIComponent(namespace || "");
    const nm = decodeURIComponent(name || "");
    const [svc, setSvc] = useState(null);
    const [pods, setPods] = useState([]);

    useEffect(() => {
        let alive = true;
        const q = `?namespace=${encodeURIComponent(ns)}`;
        Promise.all([
            api.get(`/services${q}`).catch(() => ({ data: [] })),
            api.get(`/pods${q}`).catch(() => ({ data: [] })),
        ]).then(([sRes, pRes]) => {
            if (!alive) return;
            const found = (sRes.data || []).find((s) => s.name === nm);
            setSvc(found || false);
            setPods(pRes.data || []);
        });
        return () => {
            alive = false;
        };
    }, [ns, nm]);

    const matchingPods = useMemo(() => {
        if (!svc?.selector) return [];
        return pods.filter((p) => labelsMatch(p.labels, svc.selector));
    }, [pods, svc]);

    if (svc === null) {
        return (
            <div className="page space-y-4">
                <Skeleton className="h-20 rounded-2xl bg-muted" />
                <Skeleton className="h-96 rounded-2xl bg-muted" />
            </div>
        );
    }

    if (svc === false) {
        return (
            <div className="page space-y-4">
                <button type="button" className="btn btn-line btn-sm" onClick={() => navigate("/services")}>
                    <ArrowLeft className="h-3.5 w-3.5" /> {t("pages:services.title")}
                </button>
                <GlassCard className="empty">
<EmptyState art="search" compact title="">
                    <Trans i18nKey="pages:serviceDetail.notFound" values={{ name: `${ns}/${nm}` }} components={{ mono: <span className="mono text-foreground" /> }} />
</EmptyState>
                </GlassCard>
            </div>
        );
    }

    return (
        <div className="page space-y-6">
            <DetailHeader
                eyebrow="Service"
                name={nm}
                meta={
                    <>
                        <Link to={`/namespaces/${encodeURIComponent(ns)}`} className="mono text-tone-link hover:underline">
                            {ns}
                        </Link>
                        <span>·</span>
                        <Badge variant="secondary">{svc.type}</Badge>
                        <span>·</span>
                        <span className="mono">{svc.clusterIP || "—"}</span>{svc.clusterIP && <CopyButton value={svc.clusterIP} what={svc.name} />}
                        <span>·</span>
                        <span>{svc.age || "—"}</span>
                    </>
                }
                action={
                    <button type="button" className="btn btn-line btn-sm" onClick={() => navigate("/services")}>
                        <ArrowLeft className="h-3.5 w-3.5" /> {t("pages:serviceDetail.allServices")}
                    </button>
                }
            />

            <GlassCard>
                <SpecTable
                    title={t("pages:services.columns.ports")}
                    columns={1}
                    rows={(svc.ports || []).map((p, i) => ({
                        label: p.name || `port-${i}`,
                        value: `${p.port}${p.targetPort ? ` → ${p.targetPort}` : ""} / ${p.protocol || "TCP"}`,
                        mono: true,
                    }))}
                />
            </GlassCard>

            {svc.selector && Object.keys(svc.selector).length > 0 && (
                <GlassCard>
                    <SpecTable
                        title={t("pages:serviceDetail.selector")}
                        rows={Object.entries(svc.selector).map(([k, v]) => ({ label: k, value: v, mono: true }))}
                    />
                </GlassCard>
            )}

            <GlassCard className="overflow-hidden">
                <div className="flex items-center gap-2 border-b px-4 py-3 text-sm font-medium">
                    <Network className="h-4 w-4 text-tone-link" /> {t("pages:serviceDetail.endpoints", { n: (svc.endpoints || []).length })}
                </div>
                {(svc.endpoints || []).length === 0 ? (
                    <div className="px-4 py-8 text-center text-sm text-muted-foreground">{t("pages:serviceDetail.noEndpoints")}</div>
                ) : (
                    <div className="flex flex-wrap gap-2 p-4">
                        {(svc.endpoints || []).map((ep) => (
                            <Badge key={ep} variant="outline" className="mono text-[12px]">
                                {ep}
                            </Badge>
                        ))}
                    </div>
                )}
            </GlassCard>

            <GlassCard className="overflow-hidden">
                <div className="card-h">
                    <h2 className="text-[15px]">{t("pages:serviceDetail.matchingPods", { n: matchingPods.length })}</h2>
                </div>
                {matchingPods.length === 0 ? (
                    <div className="empty"><EmptyState art="search">{t("pages:serviceDetail.noMatchingPods")}</EmptyState></div>
                ) : (
                    <table className="tbl">
                        <thead>
                            <tr>
                                <th>{t("common:fields.name")}</th>
                                <th>{t("common:fields.status")}</th>
                                <th>IP</th>
                                <th>{t("common:fields.node")}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {matchingPods.map((p) => (
                                <tr
                                    key={p.name} className="cursor-pointer"
                                    onClick={() => navigate(`/pods/${encodeURIComponent(ns)}/${encodeURIComponent(p.name)}`)}
                                >
                                    <td className="name mono">{p.name}</td>
                                    <td>
                                        <StatusBadge status={p.status} />
                                    </td>
                                    <td className="mono num">{p.ip || "—"}</td>
                                    <td className="mono num">{p.node || "—"}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </GlassCard>
        </div>
    );
}
