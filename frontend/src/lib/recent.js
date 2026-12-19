// The last few pages visited, for the command palette's "Recent" group. Stored in this browser.
const KEY = "axiom-recent-pages";
const MAX = 6;
const SKIP = /^\/(login|overview)?$/;

export function getRecent() {
    try {
        const v = JSON.parse(localStorage.getItem(KEY) || "[]");
        return Array.isArray(v) ? v.filter((r) => r && typeof r.to === "string" && typeof r.label === "string") : [];
    } catch {
        return [];
    }
}

/** Records a page; `label` is the page's tab title without the " · Axiom" suffix. */
export function recordPage(to, label) {
    if (SKIP.test(to) || !label || label === "Axiom") return;
    try {
        const list = [{ to, label }, ...getRecent().filter((r) => r.to !== to)].slice(0, MAX);
        localStorage.setItem(KEY, JSON.stringify(list));
    } catch {
        /* private mode: no history */
    }
}
