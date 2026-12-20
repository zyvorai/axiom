// Unit tests for src/lib/chartData.mjs: `npm run test:unit` (node's built-in runner, no dependency).
import test from "node:test";
import assert from "node:assert/strict";
import { podPhase, phaseTotals, namespacePhaseMatrix, restartLeaders, cellLevel, bucketEvents, capacityByClass, bytesOf, gaugeStatus, seriesStats, trendSummary, axisTop, attentionItems, podLoadByNode } from "../src/lib/chartData.mjs";

test("podPhase groups statuses", () => {
    assert.equal(podPhase("Running"), "running");
    assert.equal(podPhase("Completed"), "done");
    assert.equal(podPhase("ContainerCreating"), "pending");
    assert.equal(podPhase("Init:0/1"), "pending");
    for (const s of ["CrashLoopBackOff", "Error", "Failed", "OOMKilled", "Unknown", ""]) assert.equal(podPhase(s), "failing", s);
});

test("phaseTotals counts every pod once", () => {
    const t = phaseTotals([{ status: "Running" }, { status: "Running" }, { status: "Pending" }, { status: "Error" }]);
    assert.deepEqual(t, { running: 2, pending: 1, done: 0, failing: 1, total: 4 });
});

test("namespace matrix sorts failing first and folds the tail", () => {
    const pods = [];
    for (let i = 0; i < 12; i++) pods.push({ namespace: `ns${i}`, status: "Running" });
    pods.push({ namespace: "bad", status: "Error" });
    const m = namespacePhaseMatrix(pods, 5);
    assert.equal(m.length, 5);
    assert.equal(m[0].key, "bad");
    const other = m[m.length - 1];
    assert.equal(other.key, null);
    assert.equal(other.count, 9);
    assert.equal(m.reduce((n, r) => n + r.total, 0), 13);
});

test("restartLeaders ignores zero and sorts", () => {
    const l = restartLeaders([{ name: "a", namespace: "x", restarts: 0 }, { name: "b", namespace: "x", restarts: 3 }, { name: "c", namespace: "x", restarts: 9 }], 5);
    assert.deepEqual(l.map((p) => p.name), ["c", "b"]);
});

test("cellLevel is 0 only for zero and tops out at 4", () => {
    assert.equal(cellLevel(0, 10), 0);
    assert.equal(cellLevel(1, 10), 1);
    assert.equal(cellLevel(10, 10), 4);
    assert.equal(cellLevel(5, 0), 0);
});

test("bucketEvents splits by type, honours count and the window", () => {
    const now = new Date("2026-01-01T12:00:00Z");
    const ago = (m) => new Date(now.getTime() - m * 60e3).toISOString();
    const b = bucketEvents(
        [
            { type: "Warning", reason: "BackOff", count: 4, time: ago(3) },
            { type: "Normal", count: 1, time: ago(8) },
            { type: "Warning", reason: "Old", count: 1, time: ago(25 * 60) },
            { type: "Warning", count: 1, time: "garbage" },
        ],
        now
    );
    assert.equal(b.length, 24);
    assert.equal(b[23].warning, 4);
    assert.equal(b[23].normal, 1);
    assert.deepEqual(b[23].top, ["BackOff"]);
    assert.equal(b.reduce((n, s) => n + s.warning, 0), 4);
});

test("capacityByClass sums quantities", () => {
    assert.equal(bytesOf("10Gi"), 10 * 1024 ** 3);
    assert.equal(bytesOf("nope"), 0);
    const c = capacityByClass([{ storageClass: "fast", capacity: "10Gi" }, { storageClass: "fast", capacity: "5Gi" }, { storageClass: "slow", capacity: "1Ti" }]);
    assert.deepEqual(c.map((x) => x.name), ["slow", "fast"]);
    assert.equal(c[1].bytes, 15 * 1024 ** 3);
});

test("gaugeStatus and seriesStats", () => {
    assert.equal(gaugeStatus(74), "ok");
    assert.equal(gaugeStatus(75), "high");
    assert.equal(gaugeStatus(90), "critical");
    assert.equal(seriesStats([1]), null);
    assert.deepEqual(seriesStats([3, 1, 2]), { min: 1, max: 3, last: 2, n: 3 });
});

test("trendSummary needs two samples and reports min/max/avg/last", () => {
    assert.equal(trendSummary([]), null);
    assert.equal(trendSummary([{ at: "a", v: 5 }]), null);
    assert.equal(trendSummary([{ at: "a", v: "x" }, { at: "b", v: 3 }]), null);
    const s = trendSummary([{ at: "10:00", v: 20 }, { at: "11:00", v: 60 }, { at: "12:00", v: 40 }]);
    assert.deepEqual([s.n, s.min, s.max, s.avg, s.last, s.minAt, s.maxAt, s.steady], [3, 20, 60, 40, 40, "10:00", "11:00", false]);
    assert.equal(trendSummary([{ at: "a", v: 50 }, { at: "b", v: 52 }]).steady, true);
});

test("axisTop adds headroom, stays within 20..100", () => {
    assert.equal(axisTop([]), 20);
    assert.equal(axisTop([3]), 20);
    assert.equal(axisTop([42]), 60);
    assert.equal(axisTop([95]), 100);
});

test("attentionItems lists failing nodes/pods, heavy restarts, VMs and 24h warnings", () => {
    const now = new Date("2026-01-02T12:00:00Z");
    const r = attentionItems(
        {
            overview: { vms: 3, readyVms: 2 },
            nodes: [{ name: "n1", status: "Ready" }, { name: "n2", status: "NotReady" }],
            pods: [
                { namespace: "a", name: "ok", status: "Running", restarts: 0 },
                { namespace: "a", name: "bad", status: "CrashLoopBackOff", restarts: 9 },
                { namespace: "a", name: "flappy", status: "Running", restarts: 7 },
                { namespace: "a", name: "few", status: "Running", restarts: 2 },
            ],
            events: [
                { type: "Warning", reason: "BackOff", time: "2026-01-02T11:00:00Z", count: 3 },
                { type: "Warning", reason: "Old", time: "2025-12-30T11:00:00Z" },
                { type: "Normal", reason: "Pulled", time: "2026-01-02T11:00:00Z" },
            ],
        },
        now
    );
    assert.deepEqual(r.items.map((i) => i.kind), ["node", "pod", "restarts", "vms", "warnings"]);
    assert.equal(r.items[4].count, 3);
    assert.equal(r.items[4].reason, "BackOff");
    assert.equal(r.clear, false);
});

test("attentionItems is clear only when nodes and pods loaded and nothing is wrong", () => {
    const now = new Date();
    assert.equal(attentionItems({ overview: { vms: 0, readyVms: 0 }, nodes: [{ name: "n", status: "Ready" }], pods: [], events: [] }, now).clear, true);
    assert.equal(attentionItems({ overview: {}, nodes: null, pods: null, events: null }, now).clear, false);
});

test("podLoadByNode sorts by fill and skips nodes without a limit", () => {
    const r = podLoadByNode([{ name: "a", pods: 10, allocatablePods: "110" }, { name: "b", pods: 50, allocatablePods: "100" }, { name: "c", pods: 1 }]);
    assert.deepEqual(r.map((x) => x.name), ["b", "a"]);
    assert.equal(r[0].pct, 50);
});
