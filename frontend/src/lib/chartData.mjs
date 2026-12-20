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

/**
 * Summary of a usage series [{ at, v }] (v in percent): count, min, max, average, first, last and
 * the labels of the lowest/highest samples. Null when there are fewer than two finite samples
 * (a single point is a reading, not a trend). Nothing is smoothed or filled in.
 */
export function trendSummary(points) {
    const rows = (points || []).filter((p) => Number.isFinite(Number(p?.v))).map((p) => ({ at: p.at, v: Number(p.v) }));
    if (rows.length < 2) return null;
    let lo = rows[0];
    let hi = rows[0];
    let sum = 0;
    for (const r of rows) {
        if (r.v < lo.v) lo = r;
        if (r.v > hi.v) hi = r;
        sum += r.v;
    }
    const last = rows[rows.length - 1];
    return {
        n: rows.length,
        min: lo.v,
        max: hi.v,
        avg: sum / rows.length,
        first: rows[0].v,
        last: last.v,
        minAt: lo.at,
        maxAt: hi.at,
        steady: hi.v - lo.v < 5, // under five points of swing reads as flat
    };
}

/** Top of the (visible) y axis: data max plus headroom, rounded to 10, between 20 and 100. */
export function axisTop(values) {
    const m = Math.max(0, ...(values || []).map(Number).filter(Number.isFinite));
    return Math.min(100, Math.max(20, Math.ceil((m * 1.2) / 10) * 10));
}

/**
 * What needs attention right now, from data the Overview already loads. Returns
 * { items: [{ kind, to, ...params }], clear }. Order: nodes, failing pods, restarts, VMs, warnings.
 * `events` (optional) are scanned for Warning events in the last 24 h. Nothing is guessed: a list
 * that has not loaded yet (null) contributes no items and does not count as "clear" on its own.
 */
export function attentionItems({ overview, pods, nodes, events }, now = new Date(), cap = 6) {
    const items = [];
    for (const n of Array.isArray(nodes) ? nodes : []) {
        if (n.status && n.status !== "Ready") items.push({ kind: "node", name: n.name, status: n.status, to: `/nodes/${encodeURIComponent(n.name)}` });
    }
    for (const p of Array.isArray(pods) ? pods : []) {
        if (podPhase(p.status) === "failing") {
            items.push({ kind: "pod", ns: p.namespace, name: p.name, status: p.status || "Unknown", to: `/pods/${p.namespace}/${encodeURIComponent(p.name)}` });
        }
    }
    for (const p of restartLeaders(Array.isArray(pods) ? pods : [], 3)) {
        if (p.restarts >= 5 && podPhase(p.status) !== "failing") items.push({ kind: "restarts", ns: p.namespace, name: p.name, count: p.restarts, to: `/pods/${p.namespace}/${encodeURIComponent(p.name)}` });
    }
    if (overview && overview.vms > overview.readyVms) {
        items.push({ kind: "vms", count: overview.vms - overview.readyVms, total: overview.vms, to: "/vms" });
    }
    if (Array.isArray(events)) {
        const since = now.getTime() - 24 * 3600e3;
        const reasons = new Map();
        let count = 0;
        for (const e of events) {
            const at = new Date(e.time).getTime();
            if (e.type !== "Warning" || !Number.isFinite(at) || at < since || at > now.getTime()) continue;
            const c = Math.max(1, Number(e.count) || 1);
            count += c;
            reasons.set(e.reason, (reasons.get(e.reason) || 0) + c);
        }
        if (count > 0) {
            const top = [...reasons.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))[0][0];
            items.push({ kind: "warnings", count, reason: top || "-", to: "/events" });
        }
    }
    const loaded = Array.isArray(pods) && Array.isArray(nodes);
    return { items: items.slice(0, cap), total: items.length, clear: loaded && items.length === 0 };
}

/** Pod load per node, busiest first: [{ name, used, cap, pct }]. Nodes without a pod limit are skipped. */
export function podLoadByNode(nodes) {
    return (Array.isArray(nodes) ? nodes : [])
        .map((n) => ({ name: n.name, used: Number(n.pods) || 0, cap: Number(n.allocatablePods) || 0 }))
        .filter((n) => n.cap > 0)
        .map((n) => ({ ...n, pct: (n.used / n.cap) * 100 }))
        .sort((a, b) => b.pct - a.pct || a.name.localeCompare(b.name));
}
