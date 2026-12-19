// Pure data shaping for the dashboard graphics (no React), unit-tested in scripts/chartData.test.mjs.
// Everything here works on data the API already returns; nothing is invented or smoothed.

/** Pod status string -> one of four buckets the pod graphics use. */
export function podPhase(status) {
    const s = String(status || "");
    if (s === "Running") return "running";
    if (s === "Succeeded" || s === "Completed") return "done";
    if (s === "Pending" || s === "ContainerCreating" || s === "PodInitializing" || /^Init:/.test(s) || s === "Terminating") return "pending";
    return "failing"; // Failed, CrashLoopBackOff, ImagePullBackOff, OOMKilled, Evicted, Error, Unknown ...
}

export const PHASES = ["running", "pending", "done", "failing"];

/** Count pods per phase: { running, pending, done, failing, total }. */
export function phaseTotals(pods) {
    const out = { running: 0, pending: 0, done: 0, failing: 0, total: 0 };
    for (const p of pods || []) {
        out[podPhase(p.status)]++;
        out.total++;
    }
    return out;
}

/**
 * Namespace x phase counts, busiest namespaces first. Namespaces beyond `limit` fold into one
 * "other" row (key null) so the grid keeps a fixed height.
 */
export function namespacePhaseMatrix(pods, limit = 8) {
    const by = new Map();
    for (const p of pods || []) {
        const ns = p.namespace || "default";
        if (!by.has(ns)) by.set(ns, { key: ns, running: 0, pending: 0, done: 0, failing: 0, total: 0 });
        const r = by.get(ns);
        r[podPhase(p.status)]++;
        r.total++;
    }
    const rows = [...by.values()].sort((a, b) => b.failing - a.failing || b.total - a.total || a.key.localeCompare(b.key));
    if (rows.length <= limit) return rows;
    const keep = rows.slice(0, limit - 1);
    const rest = rows.slice(limit - 1).reduce(
        (a, r) => {
            PHASES.forEach((k) => (a[k] += r[k]));
            a.total += r.total;
            a.count++;
            return a;
        },
        { key: null, running: 0, pending: 0, done: 0, failing: 0, total: 0, count: 0 }
    );
    return [...keep, rest];
}

/** Pods with restarts, most first (ties by name). Zero-restart pods are never listed. */
export function restartLeaders(pods, n = 5) {
    return (pods || [])
        .filter((p) => Number(p.restarts) > 0)
        .sort((a, b) => b.restarts - a.restarts || `${a.namespace}/${a.name}`.localeCompare(`${b.namespace}/${b.name}`))
        .slice(0, n);
}

/** Heat level 0..4 for a count against the matrix maximum (0 only for an exact zero). */
export function cellLevel(v, max) {
    if (!(v > 0) || !(max > 0)) return 0;
    return Math.min(4, 1 + Math.floor((v / max) * 3.999));
}

/**
 * Bucket events over the last `hours` hours into `n` equal slots, split Warning / Normal.
 * Events outside the window (or without a valid time) are ignored. Returns slots oldest first:
 * [{ start, end, warning, normal, events: [..first 3 warnings..] }]. `count` honours Event.count.
 */
export function bucketEvents(events, now, hours = 24, n = 24) {
    const end = now.getTime();
    const span = hours * 3600e3;
    const size = span / n;
    const slots = Array.from({ length: n }, (_, i) => ({ start: end - span + i * size, end: end - span + (i + 1) * size, warning: 0, normal: 0, top: [] }));
    for (const e of events || []) {
        const at = new Date(e.time).getTime();
        if (!Number.isFinite(at) || at > end || at < end - span) continue;
        const i = Math.min(n - 1, Math.floor((at - (end - span)) / size));
        const c = Math.max(1, Number(e.count) || 1);
        if (e.type === "Warning") {
            slots[i].warning += c;
            if (slots[i].top.length < 3 && !slots[i].top.includes(e.reason)) slots[i].top.push(e.reason);
        } else slots[i].normal += c;
    }
    return slots;
}

/** Sum capacity strings ("10Gi", "500Mi", "1Ti") to bytes; unreadable values count as 0. */
const UNITS = { Ki: 1024, Mi: 1024 ** 2, Gi: 1024 ** 3, Ti: 1024 ** 4, K: 1e3, M: 1e6, G: 1e9, T: 1e12 };
export function bytesOf(q) {
    const m = String(q ?? "").trim().match(/^([0-9.]+)\s*([A-Za-z]*)$/);
    if (!m) return 0;
    const mult = m[2] ? UNITS[m[2]] : 1;
    return mult ? parseFloat(m[1]) * mult : 0;
}

/** Provisioned bytes per storage class from PVC rows, largest first. */
export function capacityByClass(volumes) {
    const by = new Map();
    for (const v of volumes || []) {
        const k = v.storageClass || "-";
        by.set(k, (by.get(k) || 0) + bytesOf(v.capacity));
    }
    return [...by.entries()].map(([name, bytes]) => ({ name, bytes })).sort((a, b) => b.bytes - a.bytes);
}

export function formatBytes(b) {
    if (b >= 1024 ** 4) return `${+(b / 1024 ** 4).toFixed(1)} Ti`;
    if (b >= 1024 ** 3) return `${+(b / 1024 ** 3).toFixed(b >= 1024 ** 3 * 10 ? 0 : 1)} Gi`;
    return `${Math.round(b / 1024 ** 2)} Mi`;
}

/** Gauge status from a fill percentage: ok < 75 <= high < 90 <= critical. */
export const gaugeStatus = (pct) => (pct >= 90 ? "critical" : pct >= 75 ? "high" : "ok");

/** Min / max / last of a numeric series, or null when it has fewer than two finite values. */
export function seriesStats(values) {
    const v = (values || []).map(Number).filter(Number.isFinite);
    if (v.length < 2) return null;
    return { min: Math.min(...v), max: Math.max(...v), last: v[v.length - 1], n: v.length };
}
