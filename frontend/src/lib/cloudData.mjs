// Pure data shaping for the Cloud page (no React), unit-tested in scripts/cloudData.test.mjs.
// The server derives everything from node and volume metadata (internal/platform/cloud.go); this
// only turns that view into chart rows and counts. Nothing is estimated or invented.

/** Display name of a provider id; self-managed and unlabelled nodes use the translated fallbacks. */
export function providerName(view, id, fallbacks) {
    if (id === "onprem") return fallbacks.onprem;
    if (id === "unknown") return fallbacks.unknown;
    return (view?.providers || []).find((p) => p.id === id)?.label || id;
}

const sum = (rows, k) => rows.reduce((n, r) => n + (r[k] || 0), 0);

/** Headline numbers. Regions and zones count distinct names across providers. */
export function cloudTotals(view) {
    const zones = view?.zones || [];
    const regions = new Set(zones.filter((z) => z.region).map((z) => `${z.provider}|${z.region}`));
    const named = new Set(zones.filter((z) => z.zone).map((z) => `${z.provider}|${z.zone}`));
    const cloud = (view?.providers || []).filter((p) => p.id !== "onprem" && p.id !== "unknown");
    return {
        nodes: sum(view?.providers || [], "nodes"),
        providers: cloud.length,
        regions: regions.size,
        zones: named.size,
        spotPercent: view?.capacity?.spotPercent || 0,
    };
}

/** Which kinds of metadata some nodes lack, as ["zone", ...] (empty when every node has all). */
export function coverageGaps(view) {
    const c = view?.coverage;
    if (!c || !c.nodes) return [];
    return ["providerId", "region", "zone", "instanceType", "pool"].filter((k) => c[k] < c.nodes);
}

/** One row per provider for HBars. */
export function providerRows(view, fallbacks, text) {
    return (view?.providers || []).map((p) => {
        const name = providerName(view, p.id, fallbacks);
        return { key: p.id, label: name, value: p.nodes, text: String(p.nodes), tip: text(name, p.nodes, p.readyNodes) };
    });
}

/** One row per zone for HBars. Nodes with no zone label get one amber, flagged row per provider. */
export function zoneRows(view, fallbacks, labels) {
    return (view?.zones || []).map((z) => {
        const name = providerName(view, z.provider, fallbacks);
        const missing = !z.zone;
        const label = missing ? labels.noZone : z.zone;
        return {
            key: `${z.provider}|${z.region}|${z.zone}`,
            label,
            sub: name,
            value: z.nodes,
            text: String(z.nodes),
            tone: missing ? "amber" : "blue",
            flag: missing,
            tip: labels.tip(label, name, z.nodes, z.pods),
        };
    });
}

/** Spot / on-demand / no-label split of the cloud nodes, as HBars rows (zero rows kept so the shape is stable). */
export function capacityRows(view, labels) {
    const c = view?.capacity || { spot: 0, onDemand: 0, unlabelled: 0, cloudNodes: 0 };
    const total = c.cloudNodes || 0;
    const pct = (n) => (total ? `${Math.round((n / total) * 1000) / 10}%` : "0%");
    return [
        { key: "spot", label: labels.spot, value: c.spot, text: `${c.spot} (${pct(c.spot)})`, tone: "teal" },
        { key: "on-demand", label: labels.onDemand, value: c.onDemand, text: `${c.onDemand} (${pct(c.onDemand)})`, tone: "blue" },
        { key: "unlabelled", label: labels.unlabelled, value: c.unlabelled, text: `${c.unlabelled} (${pct(c.unlabelled)})`, tone: "amber", flag: c.unlabelled > 0 },
    ].map((r) => ({ ...r, max: Math.max(1, total), tip: `${r.label}: ${r.text}` }));
}

/** Top instance types for HBars; the rest fold into one "other" row. */
export function instanceRows(view, providerLabel, otherLabel, limit = 8) {
    const all = view?.instanceTypes || [];
    const top = all.slice(0, limit);
    const rows = top.map((i) => ({
        key: `${i.provider}|${i.name}`,
        label: i.name,
        sub: providerLabel(i.provider),
        value: i.count,
        text: String(i.count),
    }));
    const rest = all.slice(limit);
    if (rest.length) {
        const n = sum(rest, "count");
        rows.push({ key: "other", label: otherLabel(rest.length), value: n, text: String(n) });
    }
    return rows.map((r) => ({ ...r, tip: `${r.label}${r.sub ? ` (${r.sub})` : ""}: ${r.text}` }));
}

/** "name: n, name: n" for an aria-label or a visible text summary. */
export function summarize(rows, limit = 6) {
    const shown = rows.slice(0, limit).map((r) => `${r.sub ? `${r.label} (${r.sub})` : r.label} ${r.text}`);
    return shown.join(", ") + (rows.length > limit ? ", ..." : "");
}
