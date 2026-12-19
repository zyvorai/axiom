import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";

const MEM_UNITS = { Ki: 1024, Mi: 1024 ** 2, Gi: 1024 ** 3, Ti: 1024 ** 4, k: 1e3, K: 1e3, M: 1e6, G: 1e9, T: 1e12 };

/** Kubernetes CPU quantity ("16", "3920m") to millicores; null when unreadable. */
export function cpuToMillicores(q) {
    const s = String(q ?? "").trim();
    if (!s) return null;
    const n = parseFloat(s);
    if (!Number.isFinite(n)) return null;
    return s.endsWith("m") ? n : n * 1000;
}

/** Kubernetes memory quantity ("64Gi", "7500Mi", "1000000") to bytes; null when unreadable. */
export function memToBytes(q) {
    const s = String(q ?? "").trim();
    const m = s.match(/^([0-9.]+)\s*([A-Za-z]*)$/);
    if (!m) return null;
    const mult = m[2] ? MEM_UNITS[m[2]] : 1;
    return mult ? parseFloat(m[1]) * mult : null;
}

const clampPct = (v) => (Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : null);

/** Heat level 0 (calm) .. 3 (hot), shared by the tile colour and its text label. */
export const heatLevel = (pct) => (pct >= 90 ? 3 : pct >= 75 ? 2 : pct >= 50 ? 1 : 0);

/**
 * Per-node CPU / memory / pod pressure. There is no fleet-wide usage endpoint, so this
 * combines what exists: GET /nodes (allocatable, pod count) and one GET /nodes/{name}/metrics
 * per node (current usage), refreshed every 30 s. A node whose metrics call fails keeps
 * cpu / mem as null (shown as "no data"); pods always comes from the node list.
 */
export function useNodeHeat(nodes) {
    const [usage, setUsage] = useState({});
    const names = useMemo(() => (Array.isArray(nodes) ? nodes.map((n) => n.name).join("\n") : ""), [nodes]);
    useEffect(() => {
        if (!names) return undefined;
        let alive = true;
        const load = () =>
            Promise.all(
                names.split("\n").map((name) =>
                    api
                        .get(`/nodes/${encodeURIComponent(name)}/metrics`)
                        .then((r) => [name, r.data])
                        .catch(() => [name, null])
                )
            ).then((rows) => alive && setUsage(Object.fromEntries(rows)));
        load();
        const timer = setInterval(load, 30000);
        return () => {
            alive = false;
            clearInterval(timer);
        };
    }, [names]);

    return useMemo(
        () =>
            (Array.isArray(nodes) ? nodes : []).map((n) => {
                const u = usage[n.name];
                const cpuCap = cpuToMillicores(n.allocatableCpu || n.cpu);
                const memCap = memToBytes(n.allocatableMemory || n.memory);
                const podCap = Number(n.allocatablePods);
                return {
                    name: n.name,
                    status: n.status,
                    role: n.role,
                    cpu: u && cpuCap > 0 ? clampPct((u.cpuMillicores / cpuCap) * 100) : null,
                    memory: u && memCap > 0 ? clampPct((u.memoryBytes / memCap) * 100) : null,
                    pods: podCap > 0 ? clampPct((Number(n.pods) / podCap) * 100) : null,
                    podCount: Number(n.pods),
                    podCap,
                };
            }),
        [nodes, usage]
    );
}

/**
 * Recent CPU history per node (GET /nodes/{name}/metrics `points`, millicores), for sparklines.
 * Returns { [name]: number[] }; a node with no series (metrics-server absent) is missing, and the
 * sparkline then draws a dash instead of a line. Refreshed every 60 s.
 */
export function useNodeSeries(nodes) {
    const [series, setSeries] = useState({});
    const names = useMemo(() => (Array.isArray(nodes) ? nodes.map((n) => n.name).join("\n") : ""), [nodes]);
    useEffect(() => {
        if (!names) return undefined;
        let alive = true;
        const load = () =>
            Promise.all(
                names.split("\n").map((name) =>
                    api
                        .get(`/nodes/${encodeURIComponent(name)}/metrics`)
                        .then((r) => [name, (r.data?.points || []).map((p) => Number(p.cpuMillicores)).filter(Number.isFinite)])
                        .catch(() => [name, []])
                )
            ).then((rows) => alive && setSeries(Object.fromEntries(rows.filter(([, v]) => v.length > 1))));
        load();
        const timer = setInterval(load, 60000);
        return () => {
            alive = false;
            clearInterval(timer);
        };
    }, [names]);
    return series;
}
