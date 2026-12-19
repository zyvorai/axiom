/*
 * Responsive columns for the shared tables (used by components/TableTools.jsx).
 *
 * A table that is wider than its container hides its least important columns, one at a time, until
 * it fits (no sideways scrolling inside the card). Which column goes first:
 *   1. never the first column (the name) or a column with an empty header (row actions),
 *   2. columns marked `data-keep` on their <th> last,
 *   3. columns whose cells hold a status pill or a button after the plain ones,
 *   4. otherwise from the right: the later a column, the earlier it goes.
 * A person can override this per table with the Columns menu; that choice is remembered in
 * localStorage by the table's header signature. Cells are hidden with `data-col-hidden` (CSS in
 * styles/tables.css), so React keeps owning the markup.
 */
const KEY = "axiom-columns";

function readStore() {
    try {
        return JSON.parse(localStorage.getItem(KEY) || "{}") || {};
    } catch {
        return {};
    }
}

/** A header's visible text ("" for an actions column whose label is screen-reader-only). */
export function headLabel(th) {
    const c = th.cloneNode(true);
    c.querySelectorAll(".sr-only").forEach((n) => n.remove());
    return c.textContent.trim();
}

export function signatureOf(table) {
    const head = table.tHead?.rows[0];
    if (!head) return "";
    return `${location.pathname.split("/").slice(0, 2).join("/")}|${[...head.cells].map(headLabel).join("¦")}`;
}

/** The hidden column indexes a person chose for this table, or null for "fit automatically". */
export function getChoice(sig) {
    const v = readStore()[sig];
    return Array.isArray(v) ? v : null;
}

export function setChoice(sig, hiddenIdx) {
    const s = readStore();
    if (hiddenIdx === null) delete s[sig];
    else s[sig] = hiddenIdx;
    try {
        localStorage.setItem(KEY, JSON.stringify(s));
    } catch {
        /* private mode: the choice lasts for this page only */
    }
}

/** Columns in the order they should disappear (first = hidden first). */
export function hideOrder(table) {
    const head = table.tHead?.rows[0];
    if (!head) return [];
    const ths = [...head.cells];
    const body = table.tBodies[0];
    const sample = body ? [...body.rows].find((r) => r.cells.length === ths.length) : null;
    const rank = [];
    const nameCol = ths.findIndex((th) => headLabel(th)); // a leading checkbox column does not count as the name
    ths.forEach((th, i) => {
        if (i <= nameCol || !headLabel(th)) return; // name, row actions: never hidden
        const pill = !!sample?.cells[i]?.querySelector(".pill, [data-status], button, .btn");
        const keep = th.hasAttribute("data-keep");
        rank.push({ i, score: (keep ? 2000 : 0) + (pill ? 1000 : 0) - i });
    });
    // lower score goes first; within a tier the right-most column goes first
    return rank.sort((a, b) => a.score - b.score).map((r) => r.i);
}

function setHidden(table, i, on) {
    for (const r of table.rows) {
        const c = r.cells[i];
        if (!c || r.cells.length !== table.tHead.rows[0].cells.length) continue;
        if (on) c.setAttribute("data-col-hidden", "");
        else c.removeAttribute("data-col-hidden");
    }
}

export function applyHidden(table, hidden) {
    const n = table.tHead?.rows[0]?.cells.length || 0;
    for (let i = 0; i < n; i++) setHidden(table, i, hidden.includes(i));
}

function available(table) {
    const p = table.parentElement;
    if (!p) return 0;
    const cs = getComputedStyle(p);
    return p.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
}

/** Does the table currently overflow its container? */
export function overflows(table) {
    const avail = available(table);
    if (avail <= 0) return false; // not laid out (hidden tab)
    return table.getBoundingClientRect().width > avail + 1;
}

/**
 * Hides columns until the table fits, unless the person chose their own set. Returns the hidden
 * indexes, whether the table fits, and the column order candidates.
 */
export function fit(table, sig) {
    const head = table.tHead?.rows[0];
    if (!head || [...head.cells].some((c) => c.colSpan > 1)) return { hidden: [], fits: true, auto: true };
    const n = head.cells.length;
    applyHidden(table, []);
    const choice = getChoice(sig);
    if (choice) {
        const first = [...head.cells].findIndex((th) => headLabel(th));
        const hidden = choice.filter((i) => i > first && i < n);
        applyHidden(table, hidden);
        return { hidden, fits: !overflows(table), auto: false };
    }
    const hidden = [];
    for (const i of hideOrder(table)) {
        if (!overflows(table)) break;
        hidden.push(i);
        applyHidden(table, hidden);
    }
    return { hidden, fits: !overflows(table), auto: true };
}
