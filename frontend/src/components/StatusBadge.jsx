import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import "@/styles/surfaces.css";

const MAP = {
    Healthy:  { tone: "var(--green)",  label: "Healthy" },
    Ready:    { tone: "var(--green)",  label: "Ready" },
    Running:  { tone: "var(--green)",  label: "Running" },
    Bound:    { tone: "var(--green)",  label: "Bound" },
    Normal:   { tone: "var(--green)",  label: "Normal" },
    Complete: { tone: "var(--green)",  label: "Complete" },
    Degraded: { tone: "var(--orange)", label: "Degraded" },
    Warning:  { tone: "var(--orange)", label: "Warning" },
    Pending:  { tone: "var(--amber)",  label: "Pending" },
    Paused:   { tone: "var(--amber)",  label: "Paused" },
    Migrating:{ tone: "var(--blue)", label: "Migrating" },
    SchedulingDisabled: { tone: "var(--blue)", label: "Cordoned" },
    NotReady: { tone: "var(--red)",  label: "NotReady" },
    Failed:   { tone: "var(--red)",  label: "Failed" },
    dropped:  { tone: "var(--red)",  label: "dropped" },
    forwarded:{ tone: "var(--green)",   label: "forwarded" },
    audit:    { tone: "var(--blue)", label: "audit" },
};

// Kubernetes reasons that have no translated label: shown as-is, but not in the neutral blue
const REASON_TONE = {
    CrashLoopBackOff: "var(--red)", ImagePullBackOff: "var(--red)", ErrImagePull: "var(--red)", OOMKilled: "var(--red)",
    Evicted: "var(--red)", Error: "var(--red)", CreateContainerConfigError: "var(--red)",
    Terminating: "var(--orange)", ContainerCreating: "var(--amber)", PodInitializing: "var(--amber)",
    Succeeded: "var(--green)", Completed: "var(--green)", Active: "var(--green)", Available: "var(--green)",
};

/** Flat tone-dot pill — see .pill in axiom-shell.css. Known statuses are translated
 * (common:status.<status>); anything else (e.g. a Kubernetes reason) is shown as-is. */
export default function StatusBadge({ status, className }) {
    const { t } = useTranslation();
    const known = Object.prototype.hasOwnProperty.call(MAP, status) ? MAP[status] : null;
    const s = known ? { ...known, label: t(`common:status.${status}`) } : { tone: REASON_TONE[status] || "var(--blue)", label: status };
    return (
        <span className={cn("pill", className)} style={{ "--c": s.tone }}>
            <i aria-hidden="true" />
            {s.label}
        </span>
    );
}
