import { useEffect, useMemo, useState } from "react";
import { Lock, Plus, Undo2, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { api } from "@/lib/api";
import { toastUndo } from "@/lib/undo";
import { diffRows, inverseChange, isEmptyChange, patchBody, rowsFrom, validateRows } from "@/lib/metadata.mjs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

/** URL of the metadata endpoint for a workload, node or namespace. */
export function metadataPath({ kind, namespace, name }) {
    const n = encodeURIComponent(name);
    if (kind === "Node") return `/nodes/${n}/metadata`;
    if (kind === "Namespace") return `/namespaces/${n}/metadata`;
    return `/workloads/${encodeURIComponent(namespace)}/${encodeURIComponent(kind)}/${n}/metadata`;
}

function Rows({ rows, setRows, label, tid }) {
    const { t } = useTranslation();
    const { errors } = useMemo(() => validateRows(rows, { label }), [rows, label]);
    const set = (i, patch) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
    const kindName = label ? t("common:fields.labels") : t("common:fields.annotations");
    return (
        <div className="space-y-2" role="group" aria-label={kindName} data-testid={`${tid}-rows`}>
            {rows.length === 0 && <div className="text-[13px] text-ink-3">{t("pages:metadata.none")}</div>}
            {rows.map((r, i) => {
                const err = errors[i] || {};
                const errText = err.key ? t(`pages:metadata.errors.${err.key}`) : err.value ? t(`pages:metadata.errors.${err.value}`) : "";
                const edited = !r.orig || r.orig.key !== r.key.trim() || r.orig.value !== r.value;
                return (
                    <div key={i} className="md-row" data-removed={r.removed ? "true" : undefined} data-locked={r.locked ? "true" : undefined}>
                        <Input
                            value={r.key}
                            readOnly={r.locked || (r.removed && true)}
                            disabled={r.removed}
                            onChange={(e) => set(i, { key: e.target.value })}
                            placeholder={t("pages:metadata.key")}
                            aria-label={t("pages:metadata.keyAria", { n: i + 1 })}
                            aria-invalid={err.key ? "true" : undefined}
                            aria-describedby={errText ? `${tid}-err-${i}` : undefined}
                            data-testid={`${tid}-key-${i}`}
                            className="mono bg-muted/30"
                        />
                        <Input
                            value={r.value}
                            readOnly={r.locked}
                            disabled={r.removed}
                            onChange={(e) => set(i, { value: e.target.value })}
                            placeholder={t("pages:metadata.value")}
                            aria-label={t("pages:metadata.valueAria", { n: i + 1 })}
                            aria-invalid={err.value ? "true" : undefined}
                            aria-describedby={errText ? `${tid}-err-${i}` : undefined}
                            data-testid={`${tid}-value-${i}`}
                            className="mono bg-muted/30"
                        />
                        {r.locked ? (
                            <span className="md-lock" title={t("pages:metadata.locked")} role="img" aria-label={t("pages:metadata.locked")}>
                                <Lock size={14} aria-hidden="true" />
                            </span>
                        ) : r.removed ? (
                            <button type="button" className="md-btn" title={t("pages:metadata.keep", { key: r.key })} aria-label={t("pages:metadata.keep", { key: r.key })} onClick={() => set(i, { removed: false })}>
                                <Undo2 size={15} aria-hidden="true" />
                            </button>
                        ) : (
                            <button
                                type="button"
                                className="md-btn"
                                title={t("pages:metadata.remove", { key: r.key || "…" })}
                                aria-label={t("pages:metadata.remove", { key: r.key || "…" })}
                                data-testid={`${tid}-remove-${i}`}
                                onClick={() => (r.orig ? set(i, { removed: true }) : setRows((rs) => rs.filter((_, j) => j !== i)))}
                            >
                                <X size={15} aria-hidden="true" />
                            </button>
                        )}
                        {errText && (
                            <div id={`${tid}-err-${i}`} role="alert" className="md-err">
                                {errText}
                            </div>
                        )}
                        {!errText && edited && !r.removed && !r.locked && <span className="sr-only">{t("pages:metadata.edited")}</span>}
                    </div>
                );
            })}
        </div>
    );
}

/**
 * Edit labels and annotations of a workload, node or namespace. Sends only what changed (a merge
 * patch), shows the validation answer per row before saving, and offers Undo in the toast afterwards.
 */
export default function MetadataEditor({ open, onOpenChange, target, labels, annotations, onSaved }) {
    const { t } = useTranslation();
    const [lrows, setLrows] = useState([]);
    const [arows, setArows] = useState([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [tab, setTab] = useState("labels");

    useEffect(() => {
        if (!open) return;
        setLrows(rowsFrom(labels));
        setArows(rowsFrom(annotations));
        setError("");
        setBusy(false);
        setTab("labels");
        // reset only when the dialog opens
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    const lv = validateRows(lrows, { label: true });
    const av = validateRows(arows, { label: false });
    const lch = diffRows(lrows);
    const ach = diffRows(arows);
    const changes = Object.keys(lch.set).length + lch.remove.length + Object.keys(ach.set).length + ach.remove.length;
    const canSave = !busy && changes > 0 && lv.ok && av.ok;

    const send = (body) => api.patch(metadataPath(target), body).then((r) => r.data);

    const save = async () => {
        setBusy(true);
        setError("");
        try {
            const res = await send(patchBody(lch, ach));
            onSaved?.(res);
            onOpenChange(false);
            const back = patchBody(inverseChange(lch, labels || {}), inverseChange(ach, annotations || {}));
            toastUndo(t("pages:metadata.saved", { name: target.name }), async () => {
                const undone = await send(back);
                onSaved?.(undone);
            });
        } catch (e) {
            setError(e?.response?.data?.error || e?.message || t("pages:metadata.failed"));
            setBusy(false);
        }
    };

    const addRow = (setRows) => setRows((rs) => [...rs, { key: "", value: "", orig: null, removed: false, locked: false }]);

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-2xl" data-testid="metadata-editor">
                <DialogHeader>
                    <DialogTitle>{t("pages:metadata.editTitle", { name: target.name })}</DialogTitle>
                    <DialogDescription>{t("pages:metadata.hint")}</DialogDescription>
                </DialogHeader>
                <Tabs value={tab} onValueChange={setTab}>
                    <TabsList className="tabs">
                        <TabsTrigger value="labels" data-testid="metadata-tab-labels">
                            {t("common:fields.labels")} ({lrows.filter((r) => !r.removed).length})
                        </TabsTrigger>
                        <TabsTrigger value="annotations" data-testid="metadata-tab-annotations">
                            {t("common:fields.annotations")} ({arows.filter((r) => !r.removed).length})
                        </TabsTrigger>
                    </TabsList>
                    <TabsContent value="labels" className="mt-3">
                        <Rows rows={lrows} setRows={setLrows} label tid="md-l" />
                        <Button size="sm" variant="ghost" onClick={() => addRow(setLrows)} className="mt-2 text-xs text-muted-foreground" data-testid="metadata-add-label">
                            <Plus className="mr-1 h-3.5 w-3.5" aria-hidden="true" /> {t("pages:metadata.addLabel")}
                        </Button>
                    </TabsContent>
                    <TabsContent value="annotations" className="mt-3">
                        <Rows rows={arows} setRows={setArows} label={false} tid="md-a" />
                        <Button size="sm" variant="ghost" onClick={() => addRow(setArows)} className="mt-2 text-xs text-muted-foreground" data-testid="metadata-add-annotation">
                            <Plus className="mr-1 h-3.5 w-3.5" aria-hidden="true" /> {t("pages:metadata.addAnnotation")}
                        </Button>
                    </TabsContent>
                </Tabs>
                {error && (
                    <div role="alert" className="md-err" data-testid="metadata-error">
                        {error}
                    </div>
                )}
                <DialogFooter className="items-center gap-2 sm:justify-between">
                    <span className="text-[12.5px] text-ink-3" role="status" data-testid="metadata-pending">
                        {changes > 0 ? t("pages:metadata.pending", { n: changes }) : t("pages:metadata.noChanges")}
                    </span>
                    <div className="flex gap-2">
                        <Button variant="outline" onClick={() => onOpenChange(false)} className="rounded-xl">
                            {t("common:actions.cancel")}
                        </Button>
                        <Button variant="brand" onClick={save} disabled={!canSave} data-testid="metadata-save" className="rounded-xl">
                            {busy ? t("common:actions.saving") : t("common:actions.save")}
                        </Button>
                    </div>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
