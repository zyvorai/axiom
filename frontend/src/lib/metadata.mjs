// Labels and annotations editor logic, kept free of React so it can be unit tested
// (scripts/metadata.test.mjs). The rules mirror internal/platform/metadata.go: the server validates
// again, this only gives the answer before the request is sent.

const NAME_RE = /^[A-Za-z0-9]([-A-Za-z0-9_.]*[A-Za-z0-9])?$/;
const VALUE_RE = /^(([A-Za-z0-9][-A-Za-z0-9_.]*)?[A-Za-z0-9])?$/;
const DNS_RE = /^[a-z0-9]([-a-z0-9]*[a-z0-9])?(\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*$/;
export const MAX_ANNOTATION_BYTES = 256 * 1024;

/** Keys owned by Kubernetes (kubernetes.io, k8s.io; app.kubernetes.io excepted) or by Axiom. */
export function isReserved(key) {
    const i = key.indexOf("/");
    if (i < 0) return false;
    const prefix = key.slice(0, i);
    if (prefix === "app.kubernetes.io") return false;
    return prefix === "kubernetes.io" || prefix === "k8s.io" || prefix.endsWith(".kubernetes.io") || prefix.endsWith(".k8s.io") || prefix === "axiom.zyvor.dev" || prefix.endsWith(".axiom.zyvor.dev");
}

/** Returns an i18n key under pages:metadata.errors, or "" when the key is fine. */
export function keyError(key) {
    if (!key) return "keyRequired";
    let name = key;
    const i = key.indexOf("/");
    if (i >= 0) {
        const prefix = key.slice(0, i);
        name = key.slice(i + 1);
        if (!prefix || prefix.length > 253 || !DNS_RE.test(prefix) || name.includes("/")) return "keyInvalid";
    }
    if (!name || name.length > 63 || !NAME_RE.test(name)) return "keyInvalid";
    if (isReserved(key)) return "reserved";
    return "";
}

export function labelValueError(value) {
    return value.length > 63 || !VALUE_RE.test(value) ? "valueInvalid" : "";
}

/**
 * rows: [{key, value, orig: {key, value} | null, removed}]. Returns the validation state of each row
 * (by index) and whether the whole form can be saved.
 */
export function validateRows(rows, { label }) {
    const seen = new Map();
    const errors = rows.map(() => ({ key: "", value: "" }));
    rows.forEach((r, i) => {
        if (r.removed) return;
        const k = r.key.trim();
        if (r.locked) return void seen.set(k, i);
        const untouched = r.orig && r.orig.key === k && r.orig.value === r.value;
        if (untouched) return void seen.set(k, i);
        errors[i].key = keyError(k);
        if (label && !errors[i].key) errors[i].value = labelValueError(r.value);
        if (!errors[i].key) {
            if (seen.has(k)) errors[i].key = "duplicate";
            seen.set(k, i);
        }
    });
    if (!label) {
        const size = rows.filter((r) => !r.removed).reduce((n, r) => n + r.key.length + r.value.length, 0);
        if (size > MAX_ANNOTATION_BYTES) errors.push({ key: "", value: "tooBig" });
    }
    return { errors, ok: errors.every((e) => !e.key && !e.value) };
}

/** The merge change {set, remove} that turns the original rows into the edited ones. */
export function diffRows(rows) {
    const set = {};
    const remove = [];
    for (const r of rows) {
        if (r.locked) continue;
        const key = r.key.trim();
        if (r.orig && r.removed) {
            remove.push(r.orig.key);
        } else if (r.orig) {
            if (key !== r.orig.key) {
                remove.push(r.orig.key);
                set[key] = r.value;
            } else if (r.value !== r.orig.value) set[key] = r.value;
        } else if (!r.removed && key) set[key] = r.value;
    }
    // removing a key and adding it back in the same edit is just a new value
    return { set, remove: remove.filter((k) => !Object.prototype.hasOwnProperty.call(set, k)) };
}

/** The change that undoes `change` against the values that were there (`before`, a plain object). */
export function inverseChange(change, before) {
    const set = {};
    const remove = [];
    for (const k of Object.keys(change.set)) {
        if (Object.prototype.hasOwnProperty.call(before, k)) set[k] = before[k];
        else remove.push(k);
    }
    for (const k of change.remove) if (Object.prototype.hasOwnProperty.call(before, k)) set[k] = before[k];
    return { set, remove };
}

export const isEmptyChange = (c) => Object.keys(c.set).length === 0 && c.remove.length === 0;

/** Request body for PATCH .../metadata, omitting empty halves. */
export function patchBody(labels, annotations) {
    const part = (c) => ({ ...(Object.keys(c.set).length ? { set: c.set } : {}), ...(c.remove.length ? { remove: c.remove } : {}) });
    return { labels: part(labels), annotations: part(annotations) };
}

export function rowsFrom(obj) {
    return Object.entries(obj || {})
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, value]) => ({ key, value: String(value), orig: { key, value: String(value) }, removed: false, locked: isReserved(key) }));
}
