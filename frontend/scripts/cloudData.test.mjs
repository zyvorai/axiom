// Unit tests for src/lib/cloudData.mjs: `npm run test:unit` (node's built-in runner, no dependency).
import test from "node:test";
import assert from "node:assert/strict";
import { providerName, cloudTotals, coverageGaps, providerRows, zoneRows, capacityRows, instanceRows, summarize } from "../src/lib/cloudData.mjs";

const fallbacks = { onprem: "Self-managed", unknown: "No provider ID" };
const view = {
    providers: [
        { id: "aws", label: "AWS", nodes: 7, readyNodes: 7 },
        { id: "gcp", label: "Google Cloud", nodes: 5, readyNodes: 4 },
        { id: "onprem", label: "Self-managed", nodes: 4, readyNodes: 4 },
    ],
    zones: [
        { provider: "aws", region: "eu-west-1", zone: "eu-west-1a", nodes: 4, pods: 20, volumes: 1 },
        { provider: "aws", region: "eu-west-1", zone: "eu-west-1b", nodes: 3, pods: 9, volumes: 2 },
        { provider: "gcp", region: "europe-west1", zone: "europe-west1-b", nodes: 5, pods: 11, volumes: 0 },
        { provider: "onprem", nodes: 4, pods: 30, volumes: 0 },
    ],
    capacity: { cloudNodes: 12, spot: 3, onDemand: 4, unlabelled: 5, spotPercent: 25 },
    coverage: { nodes: 16, providerId: 16, region: 12, zone: 12, instanceType: 12, pool: 12, capacity: 7 },
    instanceTypes: [
        { provider: "aws", name: "m6i.xlarge", count: 4 },
        { provider: "gcp", name: "e2-standard-4", count: 3 },
        { provider: "aws", name: "c6i.2xlarge", count: 3 },
    ],
};

test("providerName uses the API label and the translated fallbacks for self-managed and unlabelled nodes", () => {
    assert.equal(providerName(view, "aws", fallbacks), "AWS");
    assert.equal(providerName(view, "onprem", fallbacks), "Self-managed");
    assert.equal(providerName(view, "unknown", fallbacks), "No provider ID");
    assert.equal(providerName(view, "foocloud", fallbacks), "foocloud");
});

test("cloudTotals counts cloud providers only and distinct regions and zones", () => {
    assert.deepEqual(cloudTotals(view), { nodes: 16, providers: 2, regions: 2, zones: 3, spotPercent: 25 });
    assert.deepEqual(cloudTotals(null), { nodes: 0, providers: 0, regions: 0, zones: 0, spotPercent: 0 });
});

test("coverageGaps names what some nodes lack and is empty when nothing is missing", () => {
    assert.deepEqual(coverageGaps(view), ["region", "zone", "instanceType", "pool"]);
    assert.deepEqual(coverageGaps({ coverage: { nodes: 2, providerId: 2, region: 2, zone: 2, instanceType: 2, pool: 2 } }), []);
    assert.deepEqual(coverageGaps({ coverage: { nodes: 0 } }), []);
});

test("providerRows and zoneRows carry a text value and a tip for every row", () => {
    const text = (n, c, r) => `${n}: ${c} nodes, ${r} ready`;
    const p = providerRows(view, fallbacks, text);
    assert.equal(p[1].tip, "Google Cloud: 5 nodes, 4 ready");
    const z = zoneRows(view, fallbacks, { noZone: "no zone label", tip: (l, n, c, p2) => `${l} ${n} ${c} ${p2}` });
    assert.equal(z.length, 4);
    assert.equal(z[0].label, "eu-west-1a");
    assert.equal(z[0].sub, "AWS");
    assert.equal(z[3].label, "no zone label");
    assert.equal(z[3].flag, true);
    assert.equal(z[3].tone, "amber");
    assert.equal(z[0].flag, false);
});

test("capacityRows share the cloud node total as their scale and flag unlabelled nodes", () => {
    const r = capacityRows(view, { spot: "Spot", onDemand: "On-demand", unlabelled: "No capacity label" });
    assert.deepEqual(r.map((x) => x.text), ["3 (25%)", "4 (33.3%)", "5 (41.7%)"]);
    assert.ok(r.every((x) => x.max === 12));
    assert.equal(r[2].flag, true);
    const none = capacityRows({}, { spot: "Spot", onDemand: "On-demand", unlabelled: "x" });
    assert.deepEqual(none.map((x) => x.text), ["0 (0%)", "0 (0%)", "0 (0%)"]);
    assert.equal(none[2].flag, false);
});

test("instanceRows folds the tail into one other row", () => {
    const rows = instanceRows(view, (id) => id.toUpperCase(), (n) => `${n} other types`, 2);
    assert.deepEqual(rows.map((r) => [r.label, r.value]), [["m6i.xlarge", 4], ["e2-standard-4", 3], ["1 other types", 3]]);
    assert.equal(rows[0].tip, "m6i.xlarge (AWS): 4");
    assert.equal(instanceRows({}, (x) => x, (n) => n).length, 0);
});

test("summarize lists the first rows and marks a longer list", () => {
    const rows = [{ label: "a", text: "1" }, { label: "b", sub: "AWS", text: "2" }, { label: "c", text: "3" }];
    assert.equal(summarize(rows), "a 1, b (AWS) 2, c 3");
    assert.equal(summarize(rows, 2), "a 1, b (AWS) 2, ...");
});
