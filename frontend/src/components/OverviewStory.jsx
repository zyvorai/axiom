import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AlertTriangle, ArrowRight, CheckCircle2, Rocket } from "lucide-react";
import { attentionItems } from "@/lib/chartData.mjs";
import { Skeleton } from "@/components/ui/skeleton";
import "@/styles/charts.css";

const sentence = (t, i) => {
    switch (i.kind) {
        case "node":
            return t("pages:insight.story.node", { name: i.name, status: i.status });
        case "pod":
            return t("pages:insight.story.pod", { ns: i.ns, name: i.name, status: i.status });
        case "restarts":
            return t("pages:insight.story.restarts", { ns: i.ns, name: i.name, count: i.count });
        case "vms":
            return t("pages:insight.story.vms", { count: i.count, total: i.total });
        default:
            return t("pages:insight.story.warnings", { count: i.count, reason: i.reason });
    }
};

/**
 * The Overview "story": one sentence on how the cluster is doing, the facts behind it, and the
 * things to look at first (each links to the page that explains it). Everything comes from data
 * the Overview already loads; while pods or nodes are still loading it shows a skeleton rather
 * than claiming all is well, and an empty cluster gets a first-run pointer instead.
 */
export default function OverviewStory({ overview, pods, nodes, events }) {
    const { t } = useTranslation();
    const loaded = Array.isArray(pods) && Array.isArray(nodes);
    if (!loaded) {
        return <Skeleton className="mb-5 h-28 w-full rounded-3xl bg-muted" aria-hidden="true" />;
    }
    const empty = overview.pods === 0 && overview.workloads === 0;
    const { items, total, clear } = attentionItems({ overview, pods, nodes, events });
    const facts = [
        t("pages:insight.story.factNodes", { ready: overview.readyNodes, total: overview.nodes }),
        t("pages:insight.story.factPods", { running: overview.runningPods, total: overview.pods }),
        t("pages:insight.story.factWorkloads", { count: overview.workloads }),
    ];
    if (empty) {
        return (
            <section className="story" data-testid="overview-story" data-state="first-run" aria-labelledby="story-h">
                <h2 id="story-h">
                    <Rocket size={18} aria-hidden="true" /> {t("pages:insight.story.firstRunTitle")}
                </h2>
                <p>{t("pages:insight.story.firstRunBody")}</p>
                <Link to="/workloads" className="btn btn-fill">
                    {t("pages:insight.story.firstRunCta")} <ArrowRight size={14} />
                </Link>
            </section>
        );
    }
    return (
        <section className="story" data-testid="overview-story" data-state={clear ? "clear" : "attention"} aria-labelledby="story-h">
            <h2 id="story-h">
                {clear ? <CheckCircle2 size={18} aria-hidden="true" /> : <AlertTriangle size={18} aria-hidden="true" />}
                {clear ? t("pages:insight.story.clear") : t("pages:insight.story.attention", { count: total })}
            </h2>
            <p className="story-facts">{facts.join(" · ")}</p>
            {items.length > 0 && (
                <ul className="story-list">
                    {items.map((i, n) => (
                        <li key={`${i.kind}-${n}`}>
                            <Link to={i.to}>
                                {sentence(t, i)} <ArrowRight size={13} aria-hidden="true" />
                            </Link>
                        </li>
                    ))}
                </ul>
            )}
            {total > items.length && <p className="story-more">{t("pages:insight.story.more", { count: total - items.length })}</p>}
        </section>
    );
}
