// Unit tests for src/lib/chartData.mjs: `npm run test:unit` (node's built-in runner, no dependency).
import test from "node:test";
import assert from "node:assert/strict";
import { podPhase, phaseTotals, namespacePhaseMatrix, restartLeaders, cellLevel, bucketEvents, capacityByClass, bytesOf, gaugeStatus, seriesStats } from "../src/lib/chartData.mjs";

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
