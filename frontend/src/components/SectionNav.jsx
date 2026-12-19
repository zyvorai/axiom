import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { History, Star } from "lucide-react";
import { useTranslation } from "react-i18next";
import { NAV } from "@/constants/testIds";
import { sectionForPath } from "@/constants/navItems";
import { useAlertsCount } from "@/lib/alerts";
import { useNavItems } from "@/lib/useNavItems";
import { usePins } from "@/lib/pins";
import { getRecent } from "@/lib/recent";

// Moves focus from `from` to the link that lies in `dir` (up/down by row, left/right within a row),
// the way arrow keys behave in a grid. Returns the element focused, or null at an edge.
function neighbour(links, from, dir) {
    const here = from.getBoundingClientRect();
    const cx = here.left + here.width / 2;
    const cy = here.top + here.height / 2;
    let best = null;
    let bestScore = Infinity;
    for (const el of links) {
        if (el === from) continue;
        const r = el.getBoundingClientRect();
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;
        const dx = x - cx;
        const dy = y - cy;
        // children sub-links sit on the same row as their item's label: treat rows with a tolerance
        const sameRow = Math.abs(dy) < 8;
        let ok;
        let score;
        if (dir === "left" || dir === "right") {
            ok = sameRow && (dir === "left" ? dx < -2 : dx > 2);
            score = Math.abs(dx);
        } else {
            ok = dir === "up" ? dy < -8 : dy > 8;
            score = Math.abs(dy) * 4 + Math.abs(dx);
        }
        if (ok && score < bestScore) {
            best = el;
            bestScore = score;
        }
    }
    best?.focus();
    return best;
}

/**
 * The section tabs of the top bar. Each opens a full-width panel with that
 * section's pages, the way apple.com's global navigation does: it opens on
 * hover or click, and closes on Escape, a click outside, leaving the bar, or
 * picking a page.
 */
export default function SectionNav() {
    const { t } = useTranslation();
    const sections = useNavItems();
    const alerts = useAlertsCount(10000);
    const { pathname } = useLocation();
    const [open, setOpen] = useState(null);
    const closeTimer = useRef(undefined);
    const openedAt = useRef(0);
    // when a tab was last clicked or keyed: the browser re-sends mouseenter to whatever is under a
    // stationary pointer after a layout shift (a language or font loading), which must not swap the panel
    const lastPick = useRef(0);
    // the section opened by a click (not hover): only a second click closes that one
    const clicked = useRef(null);
    const buttons = useRef(new Map());
    const panelRef = useRef(null);
    const pins = usePins();
    // roving focus: one tab stop in the tab strip, the section the arrow keys last landed on
    const [rover, setRover] = useState(null);
    const active = sectionForPath(sections.flatMap((s) => s.items.map((i) => ({ ...i, section: s.id }))), pathname);

    // a route change (including picking a page) closes the panel
    // The effect also runs a beat after a link click (the router commits late), so a panel that was
    // opened in the meantime (hover or click on another tab) must not be closed by it.
    useEffect(() => {
        if (Date.now() - openedAt.current < 400) return;
        setOpen(null);
        clicked.current = null;
    }, [pathname]);
    useEffect(() => () => window.clearTimeout(closeTimer.current), []);

    useEffect(() => {
        if (!open) return;
        const onKey = (e) => {
            if (e.key !== "Escape") return;
            e.stopPropagation();
            buttons.current.get(open)?.focus();
            clicked.current = null;
            setOpen(null);
        };
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, [open]);

    const openNow = (id) => {
        openedAt.current = Date.now();
        window.clearTimeout(closeTimer.current);
        setOpen(id);
    };
    const closeSoon = () => {
        window.clearTimeout(closeTimer.current);
        closeTimer.current = window.setTimeout(() => setOpen(null), 140);
    };
    const close = () => {
        clicked.current = null;
        setOpen(null);
    };

    const section = sections.find((s) => s.id === open) || null;
    // pinned pages first, then recent ones (without repeating a pin or the page you are on)
    const quick = useMemo(() => {
        if (!open) return { pinned: pins, recent: [] };
        const pinnedTo = new Set(pins.map((p) => p.to));
        const recent = getRecent().filter((r) => !pinnedTo.has(r.to) && r.to !== pathname).slice(0, 4);
        return { pinned: pins, recent };
    }, [open, pins, pathname]);
    const pendingFocus = useRef(null);
    const panelLinks = () => Array.from(panelRef.current?.querySelectorAll("a[href]") || []);
    const focusPending = () => {
        const links = panelLinks();
        const el = pendingFocus.current === "last" ? links[links.length - 1] : links[0];
        if (el) {
            el.focus();
            pendingFocus.current = null;
        }
    };
    // a panel opened with Up/Down receives focus as soon as it is in the DOM
    useEffect(() => {
        if (open && pendingFocus.current) focusPending();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);
    const tabIds = sections.map((s) => s.id);
    const tabStop = rover && tabIds.includes(rover) ? rover : tabIds.includes(active) ? active : tabIds[0];

    const onTabKey = (e, id) => {
        const i = tabIds.indexOf(id);
        let next = null;
        if (e.key === "ArrowRight") next = tabIds[(i + 1) % tabIds.length];
        else if (e.key === "ArrowLeft") next = tabIds[(i - 1 + tabIds.length) % tabIds.length];
        else if (e.key === "Home") next = tabIds[0];
        else if (e.key === "End") next = tabIds[tabIds.length - 1];
        else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            lastPick.current = Date.now();
            clicked.current = id;
            openNow(id);
            // focus its first (Down) or last (Up) link, once it is rendered
            pendingFocus.current = e.key === "ArrowDown" ? "first" : "last";
            if (open === id) focusPending();
            return;
        } else return;
        e.preventDefault();
        setRover(next);
        buttons.current.get(next)?.focus();
        // a panel that is open follows the arrow keys
        if (open) {
            clicked.current = next;
            openNow(next);
        }
    };

    const onPanelKey = (e) => {
        const links = panelLinks();
        const from = e.target.closest?.("a[href]");
        if (!from) return;
        const dir = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" }[e.key];
        if (dir) {
            e.preventDefault();
            const moved = neighbour(links, from, dir);
            // past the first row, Up goes back to the tab that opened this panel
            if (!moved && dir === "up") buttons.current.get(open)?.focus();
            return;
        }
        if (e.key === "Home" || e.key === "End") {
            e.preventDefault();
            (e.key === "Home" ? links[0] : links[links.length - 1])?.focus();
        }
    };
    const countFor = (key) => (key === "alerts" ? alerts : undefined);

    return (
        <div className="snav" onMouseLeave={closeSoon} onMouseEnter={() => window.clearTimeout(closeTimer.current)}>
            <ul className="snav-tabs" aria-label={t("nav:topbar.sections")}>
                {sections.map((s) => (
                    <li key={s.id}>
                        <button
                            ref={(node) => {
                                if (node) buttons.current.set(s.id, node);
                                else buttons.current.delete(s.id);
                            }}
                            type="button"
                            tabIndex={tabStop === s.id ? 0 : -1}
                            onFocus={() => setRover(s.id)}
                            onKeyDown={(e) => onTabKey(e, s.id)}
                            aria-haspopup="true"
                            data-testid={NAV.section(s.id)}
                            className="snav-tab"
                            data-active={active === s.id ? "true" : undefined}
                            data-open={open === s.id ? "true" : undefined}
                            aria-expanded={open === s.id}
                            aria-controls="snav-panel"
                            onMouseEnter={() => {
                                if (Date.now() - lastPick.current > 500) openNow(s.id);
                            }}
                            onClick={() => {
                                lastPick.current = Date.now();
                                if (open === s.id && clicked.current === s.id) close();
                                else {
                                    clicked.current = s.id;
                                    openNow(s.id);
                                }
                            }}
                        >
                            {s.label}
                        </button>
                    </li>
                ))}
            </ul>

            {section && (
                <>
                    <div className="snav-scrim" aria-hidden="true" onClick={close} />
                    <div
                        id="snav-panel"
                        ref={panelRef}
                        data-testid={NAV.panel}
                        className="snav-panel"
                        role="region"
                        aria-label={t("nav:topbar.sectionPages", { section: section.label })}
                        onKeyDown={onPanelKey}
                    >
                        <div className="snav-inner">
                            <p className="snav-title">{section.label}</p>
                            {(quick.pinned.length > 0 || quick.recent.length > 0) && (
                                <div className="snav-quick" data-testid="nav-quick">
                                    {[
                                        ["pinned", quick.pinned, Star],
                                        ["recent", quick.recent, History],
                                    ].map(
                                        ([kind, list, Icon]) =>
                                            list.length > 0 && (
                                                <div key={kind} className="snav-quick-row" role="group" aria-label={t(`nav:pins.${kind}`)} data-testid={`nav-${kind}`}>
                                                    <span className="snav-quick-h">
                                                        <Icon size={12} aria-hidden="true" /> {t(`nav:pins.${kind}`)}
                                                    </span>
                                                    {list.map((p) => (
                                                        <Link key={p.to} to={p.to} onClick={close} className="snav-chip">
                                                            {p.label}
                                                        </Link>
                                                    ))}
                                                </div>
                                            ),
                                    )}
                                </div>
                            )}
                            <ul className="snav-grid">
                                {section.items.map(({ to, label, hint, icon: Icon, key, children }) => {
                                    const cnt = countFor(key);
                                    const here = pathname === to || pathname.startsWith(`${to}/`);
                                    return (
                                        <li key={to} className="snav-item">
                                            <Link to={to} onClick={close} data-testid={NAV.link(key)} className="snav-link" aria-current={here ? "page" : undefined}>
                                                <span className="snav-icon" aria-hidden="true">
                                                    <Icon size={18} strokeWidth={1.6} />
                                                </span>
                                                <span className="snav-text">
                                                    <span className="snav-label">
                                                        {label}
                                                        {cnt != null && cnt > 0 && <span className="snav-cnt">{cnt}</span>}
                                                    </span>
                                                    {hint && <span className="snav-hint">{hint}</span>}
                                                </span>
                                            </Link>
                                            {children.length > 0 && (
                                                <ul className="snav-children" aria-label={label}>
                                                    {children.map((c) => (
                                                        <li key={c.to}>
                                                            <Link to={c.to} onClick={close}>{c.label}</Link>
                                                        </li>
                                                    ))}
                                                </ul>
                                            )}
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}
