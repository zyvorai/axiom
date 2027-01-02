import test from "node:test";
import assert from "node:assert/strict";
import { pickNamespace, scopeRequest } from "../src/lib/namespaceScope.mjs";

const mine = ["payments", "checkout"];
const ns = (cfg, selected = "checkout", allowed = mine) => scopeRequest(cfg, allowed, selected).params?.namespace;

test("an unrestricted account's requests are untouched", () => {
    const cfg = { method: "get", url: "/pods?namespace=all" };
    assert.equal(scopeRequest(cfg, [], "all"), cfg);
    assert.equal(scopeRequest(cfg, undefined, "all"), cfg);
});

test("a restricted account is put on one of its own namespaces", () => {
    assert.equal(pickNamespace(mine, "checkout"), "checkout");
    for (const other of ["all", "", null, "kube-system"]) assert.equal(pickNamespace(mine, other), "payments");
});

test("reads without a namespace get the selected one", () => {
    // /alerts is what the top-bar badge polls.
    for (const url of ["/alerts", "/pods", "/cost?window=7d"]) assert.equal(ns({ method: "get", url }), "checkout");
    assert.equal(ns({ url: "/alerts" }, "all"), "payments");
    assert.equal(ns({ method: "get", url: "/pods", params: { namespace: "all" } }), "checkout");
    const inUrl = scopeRequest({ method: "get", url: "/backups?namespace=all&x=1" }, mine, "checkout");
    assert.deepEqual([inUrl.url, inUrl.params], ["/backups?x=1", { namespace: "checkout" }]);
    assert.equal(ns({ method: "post", url: "/ai/ask", data: {} }), "checkout");
});

test("a named namespace is kept, whoever it belongs to", () => {
    for (const named of ["payments", "ml"]) {
        const cfg = { method: "get", url: `/pods?namespace=${named}` };
        assert.equal(scopeRequest(cfg, mine, "checkout"), cfg);
        assert.equal(ns({ method: "get", url: "/pods", params: { namespace: named } }), named);
    }
});

test("writes carry the namespace in their body, and nothing is guessed", () => {
    assert.equal(ns({ method: "post", url: "/configmaps", data: { namespace: "payments" } }), "payments");
    // A namespace that is not theirs is still sent as such, for the server to refuse.
    assert.equal(ns({ method: "post", url: "/secrets", data: { namespace: "ml" } }), "ml");
    for (const cfg of [
        { method: "delete", url: "/crds/g/v/widgets/x" },
        { method: "post", url: "/pods/payments/api/evict" },
        { method: "post", url: "/configmaps", data: { name: "x" } },
    ]) {
        assert.equal(scopeRequest(cfg, mine, "checkout"), cfg);
    }
});
