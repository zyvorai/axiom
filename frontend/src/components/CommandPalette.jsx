import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import {
    SunMoon,
    Keyboard,
    LogOut,
    Layers,
    Box,
    Boxes as BoxesIcon,
    FolderTree,
    FileCog,
    KeySquare,
    Network,
    Monitor,
    CalendarClock,
    History,
    Ban,
    CheckCircle2,
    RotateCw,
    GitCommitHorizontal,
    Trash2,
    Terminal,
    Rows3,
    Star,
    Server,
} from "lucide-react";
import {
    CommandDialog,
    CommandEmpty,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
    CommandSeparator,
} from "@/components/ui/command";
import { useCluster } from "@/lib/cluster";
import { SHORTCUTS_EVENT, goHint } from "@/lib/shortcuts";
import { useNamespace, ALL_NAMESPACES } from "@/lib/namespace";
import { useConfirm } from "@/components/ConfirmDialog";
import { getDensity, setDensity } from "@/lib/density";
import { kubectlFor } from "@/lib/kubectl";
import { copyText } from "@/lib/troubleshoot";
import { isPinned, togglePin } from "@/lib/pins";
import { nextPreference, useTheme } from "@/lib/theme";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api";
import { NAV_ITEMS, resolveIcon, navLabel } from "@/constants/navItems";
import { PALETTE } from "@/constants/testIds";
import { getRecent } from "@/lib/recent";
import { toastUndo } from "@/lib/undo";

export default function CommandPalette() {
    const [open, setOpen] = useState(false);
    const [pods, setPods] = useState([]);
    const [workloads, setWorkloads] = useState([]);
    const [namespaces, setNamespaces] = useState([]);
    const [configmaps, setConfigmaps] = useState([]);
    const [secrets, setSecrets] = useState([]);
    const [services, setServices] = useState([]);
    const [vms, setVms] = useState([]);
    const [jobs, setJobs] = useState([]);
    const [cronJobs, setCronJobs] = useState([]);
    const [plugins, setPlugins] = useState([]);
    const [nodes, setNodes] = useState([]);
    const [recent, setRecent] = useState([]);
    const { pathname } = useLocation();
    const [loadedResources, setLoadedResources] = useState(false);
    const navigate = useNavigate();
    const { t } = useTranslation();
    const { clusters, activate } = useCluster();
    const { preference, setTheme } = useTheme();
    const { signOut, isViewer } = useAuth();
    const confirm = useConfirm();
    const { namespace: scope, namespaces: scopeNames, setNamespace, restricted } = useNamespace();

    useEffect(() => {
        const onKey = (e) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
                e.preventDefault();
                setOpen((o) => !o);
            }
        };
        const onOpen = () => setOpen(true);
        window.addEventListener("keydown", onKey);
        window.addEventListener("axiom:palette", onOpen);
        // Readiness marker for tests and tooling: the shortcut only works once this effect has run,
        // which can be a moment after the top bar is painted on a loaded machine.
        document.documentElement.dataset.paletteReady = "1";
        return () => {
            delete document.documentElement.dataset.paletteReady;
            window.removeEventListener("keydown", onKey);
            window.removeEventListener("axiom:palette", onOpen);
        };
    }, []);

    useEffect(() => {
        if (open) setRecent(getRecent().filter((r) => r.to !== pathname));
    }, [open, pathname]);

    useEffect(() => {
        if (!open || loadedResources) return;
        setLoadedResources(true);
        Promise.all([
            api.get("/pods").catch(() => ({ data: [] })),
            api.get("/workloads").catch(() => ({ data: [] })),
            api.get("/namespaces").catch(() => ({ data: [] })),
            api.get("/configmaps").catch(() => ({ data: [] })),
            api.get("/secrets").catch(() => ({ data: [] })),
            api.get("/services").catch(() => ({ data: [] })),
            api.get("/vms").catch(() => ({ data: [] })),
            api.get("/jobs").catch(() => ({ data: [] })),
            api.get("/cronjobs").catch(() => ({ data: [] })),
            api.get("/plugins").catch(() => ({ data: [] })),
            api.get("/nodes").catch(() => ({ data: [] })),
        ]).then(([p, w, n, cm, sec, svc, vm, j, cj, pl, nd]) => {
            setNodes(Array.isArray(nd.data) ? nd.data : []);
            setPods(p.data || []);
            setWorkloads(w.data || []);
            setNamespaces(n.data || []);
            setConfigmaps((cm.data || []).slice(0, 80));
            setSecrets((sec.data || []).slice(0, 80));
            setServices((svc.data || []).slice(0, 80));
            setVms(vm.data || []);
            setJobs((j.data || []).slice(0, 80));
            setCronJobs(cj.data || []);
            setPlugins(pl.data || []);
        });
    }, [open, loadedResources]);

    const navItems = [
        ...NAV_ITEMS.map((n) => ({ ...n, label: navLabel(t, n), english: n.label })),
        ...plugins.map((p) => ({ to: `/plugins/${p.name}`, label: p.displayName, icon: resolveIcon(p.icon) })),
    ];

    // The same calls and toasts as the page buttons. Cordon/uncordon and stop/start are cheap to
    // reverse, so they run at once with an Undo toast; nothing destructive is offered here.
    const nodeAction = async (name, action) => {
        const back = action === "cordon" ? "uncordon" : "cordon";
        try {
            await api.post(`/nodes/${encodeURIComponent(name)}/${action}`);
            toastUndo(t(`toasts:nodes.${action}Requested`, { name }), () => api.post(`/nodes/${encodeURIComponent(name)}/${back}`));
        } catch (e) {
            toast.error(t(`toasts:nodes.${action}Failed`), { description: e?.response?.data?.error || e.message });
        }
    };
    const restartWorkload = async (w) => {
        try {
            await api.post(`/workloads/${w.namespace}/${w.kind}/${encodeURIComponent(w.name)}/restart`);
            toast.success(t("toasts:workloads.workloadActionRequested", { name: w.name, action: "restart" }));
        } catch (e) {
            toast.error(t("toasts:workloads.actionFailed", { action: "restart" }), { description: e?.response?.data?.error || e.message });
        }
    };

    const deleteWorkload = async (w) => {
        // the same confirm dialog and request as the Delete item in the Workloads menu
        const ok = await confirm({
            title: t("dialogs:workloads.delete.title", { kind: w.kind, name: w.name }),
            description: t("dialogs:workloads.delete.description", { name: w.name, namespace: w.namespace }),
            confirmLabel: t("common:actions.delete"),
        });
        if (!ok) return;
        try {
            await api.delete(`/workloads/${w.namespace}/${w.kind}/${encodeURIComponent(w.name)}`);
            toast.success(t("toasts:workloads.deleted", { name: w.name }));
        } catch (e) {
            toast.error(t("toasts:workloads.deleteFailed"), { description: e?.response?.data?.error || e.message });
        }
    };
    const kubectl = kubectlFor(pathname);
    const copyKubectl = async () => {
        if (!kubectl) return;
        if (await copyText(kubectl.cmd)) toast.success(t("nav:palette.copiedKubectl"), { description: kubectl.cmd });
    };
    const pageLabel = () => document.title.replace(/ · Axiom$/, "");
    const pinned = open && isPinned(pathname);
    const compact = open && getDensity() === "compact";
    const scalable = (w) => w.kind !== "CronJob" && w.kind !== "DaemonSet";

    const run = (fn) => {
        setOpen(false);
        fn();
    };

    return (
        <CommandDialog open={open} onOpenChange={setOpen} data-testid={PALETTE.dialog}>
            <CommandInput data-testid={PALETTE.input} placeholder={t("nav:palette.placeholder")} />
            <CommandList className="scrollbar-thin">
                <CommandEmpty>{t("nav:palette.empty")}</CommandEmpty>
                {recent.length > 0 && (
                    <CommandGroup heading={t("nav:palette.recent")}>
                        {recent.map(({ to, label }) => (
                            <CommandItem key={to} value={`recent ${label} ${to}`} data-testid={PALETTE.item(`recent-${to.slice(1).replace(/\//g, "-")}`)} onSelect={() => run(() => navigate(to))}>
                                <History className="mr-2 h-4 w-4 text-tone-link" />
                                {label}
                                <span className="ml-auto text-xs text-muted-foreground mono">{to}</span>
                            </CommandItem>
                        ))}
                    </CommandGroup>
                )}
                <CommandGroup heading={t("nav:palette.navigate")}>
                    {navItems.map(({ to, label, english, icon: Icon }) => (
                        <CommandItem
                            key={to}
                            value={label}
                            keywords={english && english !== label ? [english] : undefined}
                            data-testid={PALETTE.item(to.slice(1))}
                            onSelect={() => run(() => navigate(to))}
                        >
                            <Icon className="mr-2 h-4 w-4 text-tone-link" />
                            {label}
                            {goHint(to) && <kbd className="mono ml-auto rounded border border-border px-1.5 text-[12px] text-ink-3">{goHint(to)}</kbd>}
                        </CommandItem>
                    ))}
                </CommandGroup>
                {pods.length > 0 && (
                    <>
                        <CommandSeparator />
                        <CommandGroup heading={t("nav:palette.pods")}>
                            {pods.map((p) => (
                                <CommandItem
                                    key={`${p.namespace}/${p.name}`}
                                    value={`pod ${p.name} ${p.namespace}`}
                                    onSelect={() => run(() => navigate(`/pods/${p.namespace}/${encodeURIComponent(p.name)}`))}
                                >
                                    <Box className="mr-2 h-4 w-4 text-tone-green" />
                                    {p.name}
                                    <span className="ml-auto text-xs text-muted-foreground">{p.namespace}</span>
                                </CommandItem>
                            ))}
                        </CommandGroup>
                    </>
                )}
                {workloads.length > 0 && (
                    <>
                        <CommandSeparator />
                        <CommandGroup heading={t("nav:palette.workloads")}>
                            {workloads.map((w) => (
                                <CommandItem
                                    key={`${w.namespace}/${w.kind}/${w.name}`}
                                    value={`workload ${w.name} ${w.namespace} ${w.kind}`}
                                    onSelect={() => run(() => navigate(`/workloads/${w.namespace}/${w.kind}/${encodeURIComponent(w.name)}`))}
                                >
                                    <BoxesIcon className="mr-2 h-4 w-4 text-tone-amber" />
                                    {w.name}
                                    <span className="ml-auto text-xs text-muted-foreground">
                                        {w.namespace} · {w.kind}
                                    </span>
                                </CommandItem>
                            ))}
                        </CommandGroup>
                    </>
                )}
                {nodes.length > 0 && (
                    <>
                        <CommandSeparator />
                        <CommandGroup heading={t("nav:palette.nodes")}>
                            {nodes.map((n) => (
                                <CommandItem
                                    key={`open-node-${n.name}`}
                                    value={`node ${n.name} ${n.internalIp || ""} ${n.role || ""}`}
                                    data-testid={PALETTE.item(`node-${n.name}`)}
                                    onSelect={() => run(() => navigate(`/nodes/${encodeURIComponent(n.name)}`))}
                                >
                                    <Server className="mr-2 h-4 w-4 text-tone-link" />
                                    {n.name}
                                    <span className="ml-auto text-xs text-muted-foreground">{[n.role, n.status].filter(Boolean).join(" · ")}</span>
                                </CommandItem>
                            ))}
                        </CommandGroup>
                    </>
                )}
                {namespaces.length > 0 && (
                    <>
                        <CommandSeparator />
                        <CommandGroup heading={t("nav:palette.namespaces")}>
                            {namespaces.map((n) => (
                                <CommandItem
                                    key={n.name}
                                    value={`namespace ${n.name}`}
                                    onSelect={() => run(() => navigate(`/namespaces/${encodeURIComponent(n.name)}`))}
                                >
                                    <FolderTree className="mr-2 h-4 w-4 text-tone-link" />
                                    {n.name}
                                    <span className="ml-auto text-xs text-muted-foreground">{t("nav:palette.nsPods", { count: n.pods ?? 0 })}</span>
                                </CommandItem>
                            ))}
                        </CommandGroup>
                    </>
                )}
                {services.length > 0 && (
                    <>
                        <CommandSeparator />
                        <CommandGroup heading={t("nav:palette.services")}>
                            {services.map((s) => (
                                <CommandItem
                                    key={`${s.namespace}/${s.name}`}
                                    value={`service ${s.name} ${s.namespace}`}
                                    onSelect={() => run(() => navigate(`/services/${encodeURIComponent(s.namespace)}/${encodeURIComponent(s.name)}`))}
                                >
                                    <Network className="mr-2 h-4 w-4 text-tone-link" />
                                    {s.name}
                                    <span className="ml-auto text-xs text-muted-foreground">{s.namespace}</span>
                                </CommandItem>
                            ))}
                        </CommandGroup>
                    </>
                )}
                {configmaps.length > 0 && (
                    <>
                        <CommandSeparator />
                        <CommandGroup heading={t("nav:palette.configmaps")}>
                            {configmaps.map((c) => (
                                <CommandItem
                                    key={`${c.namespace}/${c.name}`}
                                    value={`configmap ${c.name} ${c.namespace}`}
                                    onSelect={() => run(() => navigate(`/configmaps/${encodeURIComponent(c.namespace)}/${encodeURIComponent(c.name)}`))}
                                >
                                    <FileCog className="mr-2 h-4 w-4 text-tone-link" />
                                    {c.name}
                                    <span className="ml-auto text-xs text-muted-foreground">{c.namespace}</span>
                                </CommandItem>
                            ))}
                        </CommandGroup>
                    </>
                )}
                {secrets.length > 0 && (
                    <>
                        <CommandSeparator />
                        <CommandGroup heading={t("nav:palette.secrets")}>
                            {secrets.map((s) => (
                                <CommandItem
                                    key={`${s.namespace}/${s.name}`}
                                    value={`secret ${s.name} ${s.namespace}`}
                                    onSelect={() => run(() => navigate(`/secrets/${encodeURIComponent(s.namespace)}/${encodeURIComponent(s.name)}`))}
                                >
                                    <KeySquare className="mr-2 h-4 w-4 text-tone-purple" />
                                    {s.name}
                                    <span className="ml-auto text-xs text-muted-foreground">{s.namespace}</span>
                                </CommandItem>
                            ))}
                        </CommandGroup>
                    </>
                )}
                {vms.length > 0 && (
                    <>
                        <CommandSeparator />
                        <CommandGroup heading={t("nav:palette.vms")}>
                            {vms.map((v) => (
                                <CommandItem
                                    key={`${v.namespace}/${v.name}`}
                                    value={`vm ${v.name} ${v.namespace}`}
                                    onSelect={() => run(() => navigate(`/vms/${encodeURIComponent(v.namespace)}/${encodeURIComponent(v.name)}`))}
                                >
                                    <Monitor className="mr-2 h-4 w-4 text-tone-amber" />
                                    {v.name}
                                    <span className="ml-auto text-xs text-muted-foreground">{v.namespace}</span>
                                </CommandItem>
                            ))}
                        </CommandGroup>
                    </>
                )}
                {(jobs.length > 0 || cronJobs.length > 0) && (
                    <>
                        <CommandSeparator />
                        <CommandGroup heading={t("nav:palette.jobs")}>
                            {cronJobs.map((c) => (
                                <CommandItem
                                    key={`cron/${c.namespace}/${c.name}`}
                                    value={`cronjob ${c.name} ${c.namespace}`}
                                    onSelect={() => run(() => navigate(`/cronjobs/${encodeURIComponent(c.namespace)}/${encodeURIComponent(c.name)}`))}
                                >
                                    <CalendarClock className="mr-2 h-4 w-4 text-tone-link" />
                                    {c.name}
                                    <span className="ml-auto text-xs text-muted-foreground">{t("nav:palette.cron", { namespace: c.namespace })}</span>
                                </CommandItem>
                            ))}
                            {jobs.map((j) => (
                                <CommandItem
                                    key={`job/${j.namespace}/${j.name}`}
                                    value={`job ${j.name} ${j.namespace}`}
                                    onSelect={() => run(() => navigate(`/jobs/${encodeURIComponent(j.namespace)}/${encodeURIComponent(j.name)}`))}
                                >
                                    <BoxesIcon className="mr-2 h-4 w-4 text-tone-green" />
                                    {j.name}
                                    <span className="ml-auto text-xs text-muted-foreground">{j.namespace}</span>
                                </CommandItem>
                            ))}
                        </CommandGroup>
                    </>
                )}
                {!isViewer && (nodes.length > 0 || workloads.length > 0) && (
                    <>
                        <CommandSeparator />
                        <CommandGroup heading={t("nav:palette.quickActions")}>
                            {nodes.map((n) => {
                                const cordoned = n.status === "SchedulingDisabled";
                                const action = cordoned ? "uncordon" : "cordon";
                                const Icon = cordoned ? CheckCircle2 : Ban;
                                return (
                                    <CommandItem
                                        key={`node-${n.name}`}
                                        value={`${action} node ${n.name}`}
                                        data-testid={PALETTE.item(`${action}-${n.name}`)}
                                        onSelect={() => run(() => nodeAction(n.name, action))}
                                    >
                                        <Icon className="mr-2 h-4 w-4 text-tone-amber" />
                                        {t(`nav:palette.${action}Node`, { name: n.name })}
                                    </CommandItem>
                                );
                            })}
                            {workloads
                                .filter((w) => w.kind !== "CronJob")
                                .map((w) => (
                                    <CommandItem
                                        key={`restart-${w.namespace}/${w.kind}/${w.name}`}
                                        value={`restart workload ${w.name} ${w.namespace}`}
                                        data-testid={PALETTE.item(`restart-${w.name}`)}
                                        onSelect={() => run(() => restartWorkload(w))}
                                    >
                                        <RotateCw className="mr-2 h-4 w-4 text-tone-amber" />
                                        {t("nav:palette.restartWorkload", { name: w.name })}
                                        <span className="ml-auto text-xs text-muted-foreground">{w.namespace}</span>
                                    </CommandItem>
                                ))}
                            {workloads.filter(scalable).map((w) => (
                                <CommandItem
                                    key={`scale-${w.namespace}/${w.kind}/${w.name}`}
                                    value={`scale workload ${w.name} ${w.namespace}`}
                                    data-testid={PALETTE.item(`scale-${w.name}`)}
                                    onSelect={() => run(() => navigate(`/workloads?scale=${encodeURIComponent(`${w.namespace}/${w.kind}/${w.name}`)}`))}
                                >
                                    <GitCommitHorizontal className="mr-2 h-4 w-4 text-tone-amber" />
                                    {t("nav:palette.scaleWorkload", { name: w.name })}
                                    <span className="ml-auto text-xs text-muted-foreground">{w.namespace}</span>
                                </CommandItem>
                            ))}
                            {workloads.map((w) => (
                                <CommandItem
                                    key={`delete-${w.namespace}/${w.kind}/${w.name}`}
                                    value={`delete workload ${w.name} ${w.namespace}`}
                                    data-testid={PALETTE.item(`delete-${w.name}`)}
                                    onSelect={() => run(() => deleteWorkload(w))}
                                >
                                    <Trash2 className="mr-2 h-4 w-4 text-tone-red" />
                                    {t("nav:palette.deleteWorkload", { name: w.name })}
                                    <span className="ml-auto text-xs text-muted-foreground">{w.namespace}</span>
                                </CommandItem>
                            ))}
                        </CommandGroup>
                    </>
                )}
                {scopeNames.length > 0 && (
                    <>
                        <CommandSeparator />
                        <CommandGroup heading={t("nav:palette.switchNamespace")}>
                            {(restricted ? scopeNames : [ALL_NAMESPACES, ...scopeNames]).map((n) => (
                                <CommandItem
                                    key={`ns-${n}`}
                                    value={`switch namespace ${n === ALL_NAMESPACES ? "all namespaces" : n}`}
                                    data-testid={PALETTE.item(`namespace-${n}`)}
                                    onSelect={() => run(() => setNamespace(n))}
                                >
                                    <FolderTree className="mr-2 h-4 w-4 text-tone-link" />
                                    {n === ALL_NAMESPACES ? t("nav:palette.allNamespaces") : n}
                                    <span className="ml-auto text-xs text-muted-foreground">{scope === n ? t("nav:palette.current") : ""}</span>
                                </CommandItem>
                            ))}
                        </CommandGroup>
                    </>
                )}
                <CommandSeparator />
                <CommandGroup heading={t("nav:palette.switchCluster")}>
                    {clusters.map((c) => (
                        <CommandItem
                            key={c.name}
                            value={`cluster ${c.label || c.name}`}
                            data-testid={PALETTE.item(`cluster-${c.name}`)}
                            onSelect={() => run(() => activate(c.name))}
                        >
                            <Layers className="mr-2 h-4 w-4 text-tone-link" />
                            {c.label || c.name}
                            <span className="ml-auto text-xs text-muted-foreground">{c.current ? t("nav:palette.current") : ""}</span>
                        </CommandItem>
                    ))}
                </CommandGroup>
                <CommandSeparator />
                <CommandGroup heading={t("nav:palette.actions")}>
                    <CommandItem
                        value="toggle theme"
                        data-testid={PALETTE.item("theme")}
                        onSelect={() => run(() => setTheme(nextPreference(preference)))}
                    >
                        <SunMoon className="mr-2 h-4 w-4 text-tone-amber" />
                        {t(`nav:palette.switchTheme.${nextPreference(preference)}`)}
                    </CommandItem>
                    {kubectl && (
                        <CommandItem value={`copy kubectl command ${kubectl.target}`} data-testid={PALETTE.item("kubectl")} onSelect={() => run(copyKubectl)}>
                            <Terminal className="mr-2 h-4 w-4 text-tone-link" />
                            {t("nav:palette.copyKubectl", { target: kubectl.target })}
                        </CommandItem>
                    )}
                    <CommandItem
                        value="pin this page unpin"
                        data-testid={PALETTE.item("pin")}
                        onSelect={() => run(() => togglePin(pathname, pageLabel()))}
                    >
                        <Star className="mr-2 h-4 w-4 text-tone-amber" />
                        {t(pinned ? "nav:palette.unpinPage" : "nav:palette.pinPage")}
                    </CommandItem>
                    <CommandItem
                        value="table density compact comfortable"
                        data-testid={PALETTE.item("density")}
                        onSelect={() => run(() => setDensity(compact ? "comfortable" : "compact"))}
                    >
                        <Rows3 className="mr-2 h-4 w-4 text-tone-link" />
                        {t(compact ? "nav:palette.densityComfortable" : "nav:palette.densityCompact")}
                    </CommandItem>
                    <CommandItem
                        value="keyboard shortcuts help"
                        data-testid={PALETTE.item("shortcuts")}
                        onSelect={() => run(() => window.dispatchEvent(new Event(SHORTCUTS_EVENT)))}
                    >
                        <Keyboard className="mr-2 h-4 w-4 text-tone-link" />
                        {t("nav:palette.shortcuts")}
                        <span className="ml-auto text-xs text-muted-foreground">?</span>
                    </CommandItem>
                    <CommandItem
                        value="sign out"
                        data-testid={PALETTE.item("signout")}
                        onSelect={() =>
                            run(() => {
                                signOut();
                                navigate("/login", { replace: true });
                            })
                        }
                    >
                        <LogOut className="mr-2 h-4 w-4 text-tone-link" />
                        {t("nav:palette.signOut")}
                    </CommandItem>
                </CommandGroup>
            </CommandList>
            <p className="border-t border-border px-4 py-2 text-[12px] text-ink-2" data-testid="palette-hint">
                {t("nav:palette.hint")}
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border px-4 py-2 text-[12px] text-ink-3" data-testid="palette-hints">
                {[
                    ["↑↓", "move"],
                    ["↵", "select"],
                    ["esc", "close"],
                ].map(([k, id]) => (
                    <span key={id} className="flex items-center gap-1.5">
                        <kbd className="mono rounded border border-border px-1.5 text-[12px]">{k}</kbd> {t(`nav:palette.hints.${id}`)}
                    </span>
                ))}
            </div>
        </CommandDialog>
    );
}
