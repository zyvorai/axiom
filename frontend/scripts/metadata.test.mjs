// Unit tests for src/lib/metadata.mjs (`npm run test:unit`).
import test from "node:test";
import assert from "node:assert/strict";
import { keyError, labelValueError, isReserved, validateRows, diffRows, inverseChange, patchBody, rowsFrom } from "../src/lib/metadata.mjs";

test("keys follow the Kubernetes qualified-name rule", () => {
    for (const k of ["team", "app.kubernetes.io/name", "example.com/owner", "A_b-c.d", "a".repeat(63)]) assert.equal(keyError(k), "", k);
    assert.equal(keyError(""), "keyRequired");
    for (const k of ["-x", "x-", "a b", "a/b/c", "/name", "Example.com/x", "a".repeat(64), `${"a".repeat(254)}/x`, "pre.fix/"]) assert.equal(keyError(k), "keyInvalid", k);
});

test("reserved keys are Kubernetes' and Axiom's, but app.kubernetes.io stays editable", () => {
    for (const k of ["kubernetes.io/hostname", "node.alpha.kubernetes.io/ttl", "k8s.io/x", "topology.k8s.io/zone", "axiom.zyvor.dev/sealed"]) assert.equal(isReserved(k), true, k);
    for (const k of ["app.kubernetes.io/name", "team", "example.com/x"]) assert.equal(isReserved(k), false, k);
    assert.equal(keyError("kubernetes.io/hostname"), "reserved");
});

test("label values: empty or up to 63 characters of the allowed set", () => {
    for (const v of ["", "core", "v1.2.3", "a_b", "x".repeat(63)]) assert.equal(labelValueError(v), "", v);
    for (const v of ["-x", "x-", "has space", "x".repeat(64), "a/b"]) assert.equal(labelValueError(v), "valueInvalid", v);
});

test("diffRows: set, change, rename and remove; locked rows never appear", () => {
    const rows = rowsFrom({ app: "web", old: "1", team: "a", "kubernetes.io/hostname": "n1" });
    const by = (k) => rows.find((r) => r.key === k);
    by("old").removed = true;
    by("team").value = "b";
    by("app").key = "application";
    rows.push({ key: "tier", value: "gold", orig: null, removed: false, locked: false });
    rows.push({ key: "dropped", value: "x", orig: null, removed: true, locked: false });
    const d = diffRows(rows);
    assert.deepEqual(d.set, { team: "b", application: "web", tier: "gold" });
    assert.deepEqual(d.remove.sort(), ["app", "old"]);
});

test("inverseChange restores the previous values and removes what was new", () => {
    const before = { app: "web", old: "1", team: "a" };
    const change = { set: { team: "b", tier: "gold" }, remove: ["old"] };
    assert.deepEqual(inverseChange(change, before), { set: { team: "a", old: "1" }, remove: ["tier"] });
});

test("validateRows flags bad keys, bad label values and duplicates, but not untouched rows", () => {
    const rows = rowsFrom({ team: "a", "x y": "legacy-invalid-but-untouched" });
    rows.push({ key: "team", value: "b", orig: null, removed: false, locked: false });
    rows.push({ key: "ok", value: "has space", orig: null, removed: false, locked: false });
    rows.push({ key: "", value: "", orig: null, removed: false, locked: false });
    const v = validateRows(rows, { label: true });
    assert.equal(v.errors[0].key, "");
    assert.equal(v.errors[1].key, "");
    assert.equal(v.errors[2].key, "duplicate");
    assert.equal(v.errors[3].value, "valueInvalid");
    assert.equal(v.errors[4].key, "keyRequired");
    assert.equal(v.ok, false);
    assert.equal(validateRows(rowsFrom({ team: "a" }), { label: true }).ok, true);
    // annotations take any value
    const ann = rowsFrom({});
    ann.push({ key: "example.com/note", value: "spaces, ünïcode and / slashes are fine", orig: null, removed: false, locked: false });
    assert.equal(validateRows(ann, { label: false }).ok, true);
});

test("patchBody omits empty halves", () => {
    assert.deepEqual(patchBody({ set: { a: "b" }, remove: [] }, { set: {}, remove: [] }), { labels: { set: { a: "b" } }, annotations: {} });
});
