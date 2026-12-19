import { useState } from "react";
import { Lock, Pencil } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/lib/auth";
import GlassCard from "@/components/GlassCard";
import KvChip, { toneForKey } from "@/components/KvChip";
import MetadataEditor from "@/components/MetadataEditor";
import { isReserved } from "@/lib/metadata.mjs";

/**
 * Labels and annotations of one object with an Edit button (hidden for the read-only viewer role).
 * `target` is {kind, namespace?, name}; `onChanged(result)` receives the labels/annotations after a
 * save or an undo.
 */
export default function MetadataPanel({ target, labels, annotations, onChanged }) {
    const { t } = useTranslation();
    const { isViewer } = useAuth();
    const [open, setOpen] = useState(false);
    const ls = Object.entries(labels || {}).sort(([a], [b]) => a.localeCompare(b));
    const as = Object.entries(annotations || {}).sort(([a], [b]) => a.localeCompare(b));
    return (
        <GlassCard className="p-5" data-testid="metadata-panel">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[15px] font-medium">{t("pages:metadata.title")}</h2>
                {!isViewer && (
                    <button type="button" className="btn btn-line btn-sm" onClick={() => setOpen(true)} data-testid="metadata-edit">
                        <Pencil size={13} aria-hidden="true" /> {t("pages:metadata.edit")}
                    </button>
                )}
            </div>
            <div className="mb-1 text-[12px] text-ink-3">{t("common:fields.labels")}</div>
            <div className="flex flex-wrap gap-x-3 gap-y-1.5" data-testid="metadata-labels">
                {ls.map(([k, v]) => (
                    <span key={k} className="inline-flex max-w-full items-center gap-1">
                        {isReserved(k) && <Lock size={11} className="shrink-0 text-ink-3" aria-label={t("pages:metadata.locked")} role="img" />}
                        <KvChip name={k} value={v} tone={toneForKey(k)} />
                    </span>
                ))}
                {ls.length === 0 && <span className="text-xs text-muted-foreground">{t("pages:metadata.none")}</span>}
            </div>
            <div className="mb-1 mt-4 text-[12px] text-ink-3">{t("common:fields.annotations")}</div>
            <dl className="md-annotations" data-testid="metadata-annotations">
                {as.map(([k, v]) => (
                    <div key={k}>
                        <dt className="mono">{k}</dt>
                        <dd className="mono" title={String(v)}>
                            {String(v)}
                        </dd>
                    </div>
                ))}
                {as.length === 0 && <span className="text-xs text-muted-foreground">{t("pages:metadata.none")}</span>}
            </dl>
            {open && <MetadataEditor open={open} onOpenChange={setOpen} target={target} labels={labels} annotations={annotations} onSaved={onChanged} />}
        </GlassCard>
    );
}

