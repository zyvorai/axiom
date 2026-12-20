import {
    LayoutDashboard,
    Server,
    Boxes,
    Component,
    Network,
    MonitorSmartphone,
    Database,
    ScrollText,
    BellRing,
    KeySquare,
    Archive,
    AlertTriangle,
    Layers,
    SlidersHorizontal,
    Cloudy,
    Waypoints,
    FolderTree,
    Sparkles,
    Rocket,
    FileCog,
    Gauge,
    CalendarClock,
    Users as UsersIcon,
    TrendingUp,
    Layers3,
    Snowflake,
    Puzzle,
    History,
    Stethoscope,
    ShieldAlert,
  Globe2,
    Cloud,
} from "lucide-react";

// Fixed name -> lucide-react component lookup for plugin-declared icons.
// Deliberately not a dynamic import: a plugin manifest can only select
// from this list, never cause arbitrary code to load.
const PLUGIN_ICON_MAP = {
    Snowflake,
    Puzzle,
    Layers3,
    Boxes,
    Database,
    Archive,
};

export function resolveIcon(name) {
    return PLUGIN_ICON_MAP[name] || Puzzle;
}

// Single source of truth for every top-level route, shared by the top-bar
// section panels and the command palette so the two can't drift out of sync.
// `section` is the tab of the top bar the page lives under.
export const NAV_ITEMS = [
    { to: "/overview", label: "Overview", icon: LayoutDashboard, key: "overview", section: "cluster" },
    { to: "/getting-started", label: "Getting Started", icon: Rocket, key: "getting-started", section: "cluster" },
    { to: "/fleet", label: "Fleet", icon: Globe2, key: "fleet", section: "cluster" },
    { to: "/nodes", label: "Nodes", icon: Server, key: "nodes", section: "cluster" },
    { to: "/cloud", label: "Cloud", icon: Cloud, key: "cloud", section: "cluster" },
    { to: "/namespaces", label: "Namespaces", icon: FolderTree, key: "namespaces", section: "cluster" },
    { to: "/workloads", label: "Workloads", icon: Boxes, key: "workloads", section: "workloads" },
    { to: "/jobs", label: "Jobs & CronJobs", icon: CalendarClock, key: "jobs", section: "workloads" },
    { to: "/pods", label: "Pods", icon: Component, key: "pods", section: "workloads" },
    { to: "/platform-intents", label: "Platform Intents", icon: Sparkles, key: "platform-intents", section: "workloads" },
    { to: "/vms", label: "Virtual Machines", icon: MonitorSmartphone, key: "vms", section: "workloads" },
    { to: "/autoscaling", label: "Autoscaling", icon: TrendingUp, key: "autoscaling", section: "workloads" },
    { to: "/networking", label: "Networking · Cilium", icon: Network, key: "networking", section: "network" },
    { to: "/services", label: "Services", icon: Waypoints, key: "services", section: "network" },
    { to: "/ingresses", label: "Ingresses", icon: Waypoints, key: "ingresses", section: "network" },
    { to: "/storage", label: "Storage", icon: Database, key: "storage", section: "storage" },
    { to: "/atlas", label: "Atlas", icon: Cloudy, key: "atlas", section: "storage" },
    { to: "/backups", label: "Backups", icon: Archive, key: "backups", section: "storage" },
    { to: "/configmaps", label: "ConfigMaps", icon: FileCog, key: "configmaps", section: "config" },
    { to: "/secrets", label: "Secrets", icon: KeySquare, key: "secrets", section: "config" },
    { to: "/quotas", label: "Quotas & Limits", icon: Gauge, key: "quotas", section: "config" },
    { to: "/custom-resources", label: "Custom Resources", icon: Layers3, key: "custom-resources", section: "config" },
    { to: "/logs", label: "Pod Logs", icon: ScrollText, key: "logs", section: "observe" },
    { to: "/events", label: "Events", icon: BellRing, key: "events", section: "observe" },
    { to: "/timeline", label: "Timeline", icon: History, key: "timeline", section: "observe" },
    { to: "/health-check", label: "Health check", icon: Stethoscope, key: "health-check", section: "observe" },
    { to: "/alerts", label: "Alerts", icon: AlertTriangle, key: "alerts", section: "observe" },
    { to: "/ops", label: "Ops", icon: Layers, key: "ops", section: "observe" },
    { to: "/security", label: "Security", icon: ShieldAlert, key: "security", section: "observe" },
    { to: "/users", label: "Users", icon: UsersIcon, key: "users", section: "admin" },
    { to: "/settings", label: "Settings", icon: SlidersHorizontal, key: "settings", section: "admin" },
];

// Sub-links shown under an item in its section panel (a few, not every tab).
// `labelKey` is an existing translation key.
const CHILDREN = {
    ops: [
        { to: "/ops/helm", labelKey: "pages:ops.tabs.helm" },
        { to: "/ops/gitops", labelKey: "pages:ops.tabs.gitops" },
        { to: "/ops/audit", labelKey: "pages:ops.tabs.audit" },
        { to: "/ops/cost", labelKey: "pages:ops.tabs.cost" },
    ],
    settings: [{ to: "/settings#clusters", labelKey: "nav:subLinks.clusters" }],
};

// Section tabs of the top bar, in order. A plugin (or any item without a
// matching section) falls into "extensions", which only shows when it has items.
export const NAV_SECTIONS = ["cluster", "workloads", "network", "storage", "config", "observe", "admin", "extensions"];

// Display label for a nav item in the active language. Built-in items are
// translated by `key` (nav:items.<key>); plugin items keep their own label.
export function navLabel(t, item) {
    return item.key && NAV_ITEMS.some((n) => n.key === item.key) ? t(`nav:items.${item.key}`) : item.label;
}

/** One-line description of a built-in item (nav:hints.<key>); plugins have none. */
export function navHint(t, item) {
    return item.key && NAV_ITEMS.some((n) => n.key === item.key) ? t(`nav:hints.${item.key}`) : "";
}

/** Sub-links of an item, labels translated. */
export function navChildren(t, item) {
    return (CHILDREN[item.key] || []).map((c) => ({ to: c.to, label: t(c.labelKey) }));
}

/** Translated section name (nav:sections.<id>). */
export function navSectionLabel(t, id) {
    return t(`nav:sections.${id}`);
}

/** The section tab a path belongs to: the longest matching item prefix, or null. */
export function sectionForPath(items, pathname) {
    const p = pathname.startsWith("/cronjobs/") ? "/jobs" : pathname;
    const hit = items
        .filter((i) => p === i.to.split("#")[0] || p.startsWith(`${i.to.split("#")[0]}/`))
        .sort((a, b) => b.to.length - a.to.length)[0];
    return hit ? hit.section || "extensions" : null;
}
