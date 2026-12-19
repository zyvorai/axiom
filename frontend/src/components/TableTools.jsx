import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Rows3, Rows4, Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { applyDensity, getDensity, setDensity } from "@/lib/density";

/*
 * Shared list behaviour for every long table in the console, so no page carries its own copy:
 *   - a toolbar above the table with a row filter (only where the page has no search box of its
 *     own) and the comfortable/compact density switch,
 *   - click-to-sort column headers (aria-sort, keyboard operable),
 *   - the sticky header and the density spacing live in styles/tables.css.
 * It enhances rendered `table.tbl` / `table.ui-table` elements in <main> that have MIN_ROWS or more
 * rows. Rows are only reordered (appended in the new order) or hidden with the `hidden` attribute,
 * never created or removed, so React keeps owning the markup; a MutationObserver re-applies the
 * sort and filter after React renders new rows.
 */
const MIN_ROWS = 8;
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const DURATION = { s: 1, m: 60, h: 3600, d: 86400, w: 604800, y: 31536000 };

// A comparable key for a cell: IPv4 address, duration ("11d", "2h30m"), plain number, else text.
export function sortKey(text) {
    const s = text.trim();
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(s)) return { n: s.split(".").reduce((a, o) => a * 256 + Number(o), 0) };
    if (/^(\d+[smhdwy])+$/.test(s)) return { n: [...s.matchAll(/(\d+)([smhdwy])/g)].reduce((a, m) => a + Number(m[1]) * DURATION[m[2]], 0) };
    if (/^-?\d+(\.\d+)?\s*(%|[A-Za-z]{0,2})?$/.test(s)) return { n: parseFloat(s) };
    if (/^\d+\/\d+$/.test(s)) return { n: parseInt(s, 10) / (parseInt(s.split("/")[1], 10) || 1) };
    return { s };
}

export function compareCells(a, b) {
    const ka = sortKey(a);
    const kb = sortKey(b);
    if (ka.n !== undefined && kb.n !== undefined) return ka.n - kb.n;
    return collator.compare(a, b);
}

function Toolbar({ state, showFilter, onFilter, filter }) {
    const { t } = useTranslation();
    const [density, setD] = useState(getDensity);
    useEffect(() => {
        const sync = () => setD(getDensity());
        window.addEventListener("axiom:density", sync);
        return () => window.removeEventListener("axiom:density", sync);
    }, []);
    return (
        <div className="tt-bar" role="toolbar" aria-label={t("common:ui.table.tools")}>
            {showFilter && (
                <label className="input tt-filter">
                    <Search size={14} className="text-ink-3" aria-hidden="true" />
                    <input
                        className="bare-input"
                        type="search"
                        data-testid="table-filter"
                        aria-label={t("common:ui.table.filter")}
                        placeholder={t("common:ui.table.filterPlaceholder")}
                        value={filter}
                        onChange={(e) => onFilter(e.target.value)}
                    />
                </label>
            )}
            <span className="tt-count" role="status" aria-live="polite" data-testid="table-count">
                {state.filtered
                    ? state.shown
                        ? t("common:ui.table.count", { shown: state.shown, total: state.total })
                        : t("common:ui.table.none")
                    : t("common:ui.table.rows", { total: state.total })}
            </span>
            <div className="seg tt-density" role="group" aria-label={t("common:ui.table.density")}>
                {[
                    ["comfortable", Rows3],
                    ["compact", Rows4],
                ].map(([id, Icon]) => (
                    <button
                        key={id}
                        type="button"
                        data-testid={`density-${id}`}
                        aria-pressed={density === id}
                        title={t(`common:ui.table.${id}`)}
                        aria-label={t(`common:ui.table.${id}`)}
                        onClick={() => setDensity(id)}
                    >
                        <Icon size={15} aria-hidden="true" />
                    </button>
                ))}
            </div>
        </div>
    );
}

function enhance(table, hasPageSearch) {
    const tbody = table.tBodies[0];
    const head = table.tHead?.rows[0];
    if (!tbody || !head) return null;
    const host = table.closest("[role=region]") || table.parentElement;
    const mount = document.createElement("div");
    mount.className = "tt-mount";
    host.parentElement.insertBefore(mount, host);
    const root = createRoot(mount);

    let seq = 0;
    const order = new WeakMap(); // row -> original position
    const st = { col: -1, dir: 1, filter: "", busy: false };
    const rowsOf = () => [...tbody.rows];

    const apply = () => {
        st.busy = true;
        const rows = rowsOf();
        for (const r of rows) if (!order.has(r)) order.set(r, seq++);
        const text = (r) => r.cells[st.col]?.innerText ?? "";
        const sorted = [...rows].sort((a, b) =>
            st.col < 0 ? order.get(a) - order.get(b) : st.dir * compareCells(text(a), text(b)) || order.get(a) - order.get(b),
        );
        if (sorted.some((r, i) => r !== rows[i])) for (const r of sorted) tbody.appendChild(r);
        const q = st.filter.trim().toLowerCase();
        let shown = 0;
        for (const r of rows) {
            const hide = q && !r.innerText.toLowerCase().includes(q);
            if (hide !== r.hidden) r.hidden = !!hide;
            if (!hide) shown++;
        }
        [...head.cells].forEach((th, i) => {
            if (th.dataset.ttSort) th.setAttribute("aria-sort", i === st.col ? (st.dir > 0 ? "ascending" : "descending") : "none");
        });
        render({ filtered: !!q, shown, total: rows.length });
        // MutationObserver callbacks run as microtasks after this returns
        queueMicrotask(() => (st.busy = false));
    };

    let last = { filtered: false, shown: 0, total: 0 };
    const render = (s) => {
        last = s;
        root.render(<Toolbar state={s} showFilter={!hasPageSearch} filter={st.filter} onFilter={(v) => ((st.filter = v), apply())} />);
    };

    const sortBy = (i) => {
        if (st.col === i) st.dir = -st.dir;
        else ((st.col = i), (st.dir = 1));
        apply();
    };
    [...head.cells].forEach((th, i) => {
        if (!th.textContent.trim() || th.querySelector("input,button,[role=checkbox]")) return;
        th.dataset.ttSort = "1";
        th.tabIndex = 0;
        th.setAttribute("aria-sort", "none");
        th.addEventListener("click", () => sortBy(i));
        th.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                sortBy(i);
            }
        });
    });

    const mo = new MutationObserver(() => {
        if (!st.busy) apply();
    });
    mo.observe(tbody, { childList: true, subtree: true, characterData: true });
    render(last);
    apply();
    return () => {
        mo.disconnect();
        setTimeout(() => root.unmount());
        mount.remove();
    };
}

/** Mounted once in the app shell; finds eligible tables as pages render. */
export default function TableTools() {
    useEffect(() => {
        applyDensity();
        const live = new Map(); // table -> cleanup
        let raf = 0;
        const scan = () => {
            raf = 0;
            for (const [tb, cleanup] of live) {
                if (!tb.isConnected) {
                    cleanup();
                    live.delete(tb);
                }
            }
            const main = document.getElementById("main-content");
            if (!main) return;
            const hasPageSearch = !!main.querySelector(".page [data-search-input]");
            main.querySelectorAll("table.tbl, table.ui-table").forEach((tb) => {
                if (live.has(tb) || tb.closest("[role=dialog],[data-no-tools]")) return;
                const body = tb.tBodies[0];
                if (!body || body.rows.length < MIN_ROWS) return;
                if ([...body.rows].some((r) => [...r.cells].some((c) => c.colSpan > 1))) return; // expandable detail rows
                const cleanup = enhance(tb, hasPageSearch);
                if (cleanup) live.set(tb, cleanup);
            });
        };
        const mo = new MutationObserver(() => {
            if (!raf) raf = requestAnimationFrame(scan);
        });
        const main = document.getElementById("main-content");
        if (main) mo.observe(main, { childList: true, subtree: true });
        scan();
        return () => {
            mo.disconnect();
            cancelAnimationFrame(raf);
            for (const c of live.values()) c();
        };
    }, []);
    return null;
}
