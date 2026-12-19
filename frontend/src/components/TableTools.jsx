import { useEffect } from "react";
import { createRoot } from "react-dom/client";
import { Columns3, Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { applyDensity } from "@/lib/density";
import DensityToggle from "@/components/DensityToggle";
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { applyHidden, fit, headLabel, setChoice, signatureOf } from "@/lib/columnFit";

/*
 * Shared list behaviour for every long table in the console, so no page carries its own copy:
 *   - a toolbar above the table with a row filter (only where the page has no search box of its
 *     own) and the comfortable/compact density switch,
 *   - click-to-sort column headers (aria-sort, keyboard operable),
 *   - the sticky header and the density spacing live in styles/tables.css.
 * It enhances rendered `table.tbl` / `table.ui-table` elements in <main> that have MIN_ROWS or more
 * rows. Every table, long or short, also fits its container: columns that do not fit are hidden
 * (lib/columnFit.js) and a Columns menu in the toolbar brings them back. Rows are only reordered (appended in the new order) or hidden with the `hidden` attribute,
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

function ColumnsMenu({ cols, onToggle, onReset }) {
    const { t } = useTranslation();
    const first = cols.labels.findIndex(Boolean);
    const toggleable = cols.labels.map((label, i) => ({ label, i })).filter((c) => c.i > first && c.label);
    const shown = cols.labels.length - cols.hidden.length;
    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <button type="button" className="btn btn-line btn-sm tt-cols" data-testid="table-columns" aria-label={t("common:ui.table.columnsLabel")}>
                    <Columns3 size={14} aria-hidden="true" />
                    {t("common:ui.table.columnsShown", { shown, total: cols.labels.length })}
                </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" data-testid="table-columns-menu">
                {toggleable.map(({ label, i }) => (
                    <DropdownMenuCheckboxItem key={i} checked={!cols.hidden.includes(i)} onSelect={(e) => e.preventDefault()} onCheckedChange={() => onToggle(i)}>
                        {label}
                    </DropdownMenuCheckboxItem>
                ))}
                {!cols.auto && (
                    <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onSelect={onReset}>{t("common:ui.table.columnsReset")}</DropdownMenuItem>
                    </>
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}

function Toolbar({ state, showFilter, onFilter, filter, full, cols, onToggleCol, onResetCols }) {
    const { t } = useTranslation();
    const showCols = cols && (cols.hidden.length > 0 || !cols.auto);
    if (!full && !showCols) return null;
    return (
        <div className="tt-bar" role="toolbar" aria-label={t("common:ui.table.tools")}>
            {full && showFilter && (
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
            {full && (
                <span className="tt-count" role="status" aria-live="polite" data-testid="table-count">
                    {state.filtered
                        ? state.shown
                            ? t("common:ui.table.count", { shown: state.shown, total: state.total })
                            : t("common:ui.table.none")
                        : t("common:ui.table.rows", { total: state.total })}
                </span>
            )}
            {showCols && <ColumnsMenu cols={cols} onToggle={onToggleCol} onReset={onResetCols} />}
            {full && <DensityToggle className="tt-density" />}
        </div>
    );
}

function enhance(table, hasPageSearch, full) {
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

    // responsive columns: hide what does not fit, remember a person's own choice per table
    const sig = signatureOf(table);
    const labels = [...head.cells].map(headLabel);
    let cols = { labels, hidden: [], auto: true };
    const scroller = table.closest(".tbl-scroll");
    const fitNow = () => {
        const r = fit(table, sig);
        cols = { labels, hidden: r.hidden, auto: r.auto };
        if (scroller) {
            if (r.fits) scroller.setAttribute("data-cols-fit", "");
            else scroller.removeAttribute("data-cols-fit");
        }
        render(last);
    };
    const toggleCol = (i) => {
        const next = cols.hidden.includes(i) ? cols.hidden.filter((x) => x !== i) : [...cols.hidden, i];
        setChoice(sig, next);
        fitNow();
    };
    const resetCols = () => {
        setChoice(sig, null);
        fitNow();
    };

    let last = { filtered: false, shown: 0, total: 0 };
    const render = (s) => {
        last = s;
        root.render(
            <Toolbar state={s} showFilter={!hasPageSearch} filter={st.filter} onFilter={(v) => ((st.filter = v), apply())} full={full} cols={cols} onToggleCol={toggleCol} onResetCols={resetCols} />,
        );
    };

    const sortBy = (i) => {
        if (st.col === i) st.dir = -st.dir;
        else ((st.col = i), (st.dir = 1));
        apply();
    };
    if (full) [...head.cells].forEach((th, i) => {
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

    let fitRaf = 0;
    const scheduleFit = () => {
        if (!fitRaf)
            fitRaf = requestAnimationFrame(() => {
                fitRaf = 0;
                if (table.isConnected) fitNow();
            });
    };
    const mo = new MutationObserver(() => {
        if (full && !st.busy) apply();
        scheduleFit();
    });
    mo.observe(tbody, { childList: true, subtree: true, characterData: true });
    const ro = new ResizeObserver(scheduleFit);
    ro.observe(table.parentElement);
    ro.observe(table);
    render(last);
    if (full) apply();
    fitNow();
    return () => {
        mo.disconnect();
        ro.disconnect();
        cancelAnimationFrame(fitRaf);
        scroller?.removeAttribute("data-cols-fit");
        applyHidden(table, []);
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
            for (const [tb, { cleanup }] of live) {
                if (!tb.isConnected) {
                    cleanup();
                    live.delete(tb);
                }
            }
            const main = document.getElementById("main-content");
            if (!main) return;
            const hasPageSearch = !!main.querySelector(".page [data-search-input]");
            main.querySelectorAll("table.tbl, table.ui-table").forEach((tb) => {
                if (tb.closest("[role=dialog],[data-no-tools]")) return;
                const body = tb.tBodies[0];
                if (!body || !tb.tHead || body.rows.length < 1) return;
                // long lists get sort, filter and density; a body cell spanning columns is an expandable detail row
                const full = body.rows.length >= MIN_ROWS && ![...body.rows].some((r) => [...r.cells].some((c) => c.colSpan > 1));
                const cur = live.get(tb);
                if (cur && cur.full === full) return;
                if (cur) cur.cleanup();
                const cleanup = enhance(tb, hasPageSearch, full);
                if (cleanup) live.set(tb, { cleanup, full });
                else live.delete(tb);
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
            for (const c of live.values()) c.cleanup();
        };
    }, []);
    return null;
}
