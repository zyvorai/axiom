import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronDown, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { NAV } from "@/constants/testIds";
import { sectionForPath } from "@/constants/navItems";
import { useNavItems } from "@/lib/useNavItems";
import { useCluster } from "@/lib/cluster";
import { ALL_NAMESPACES, useNamespace } from "@/lib/namespace";

/** The phone and tablet navigation: the same sections as the top bar, as a list in a sheet. */
export default function MobileNav({ onClose }) {
    const { t } = useTranslation();
    const sections = useNavItems();
    const { pathname } = useLocation();
    const [openId, setOpenId] = useState(() => sectionForPath(sections.flatMap((s) => s.items.map((i) => ({ ...i, section: s.id }))), pathname));
    const closeRef = useRef(null);
    const { active } = useCluster();
    const { namespace, namespaces, setNamespace, restricted } = useNamespace();
    const nsOptions = [...new Set([...namespaces, ...(namespace !== ALL_NAMESPACES ? [namespace] : [])])].sort();

    const sheetRef = useRef(null);
    const opener = useRef(typeof document !== "undefined" ? document.activeElement : null);
    const [stop, setStop] = useState(null); // the roving tab stop inside the list: an item id

    const items = () => [...(sheetRef.current?.querySelectorAll("[data-mnav-item]") || [])];
    const closeAndRestore = (returnFocus) => {
        onClose();
        const el = opener.current;
        if (returnFocus && el && el.isConnected) requestAnimationFrame(() => el.focus());
    };

    useEffect(() => {
        closeRef.current?.focus();
        const onKey = (e) => {
            if (e.key === "Escape") {
                e.preventDefault();
                closeAndRestore(true);
            } else if (e.key === "Tab" && sheetRef.current) {
                // keep Tab inside the modal sheet
                const f = [...sheetRef.current.querySelectorAll("button, a[href], select, [tabindex]:not([tabindex='-1'])")].filter((n) => !n.disabled && n.offsetParent !== null);
                if (!f.length) return;
                const first = f[0];
                const last = f[f.length - 1];
                if (e.shiftKey && document.activeElement === first) (e.preventDefault(), last.focus());
                else if (!e.shiftKey && document.activeElement === last) (e.preventDefault(), first.focus());
            }
        };
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [onClose]);

    // Arrow keys move through the section buttons and the open section's links (one tab stop,
    // roving focus); Right/Left open and close a section, Home/End jump to the ends.
    const onListKey = (e) => {
        const list = items();
        const i = list.indexOf(document.activeElement);
        if (i < 0) return;
        const go = (n) => {
            const el = list[Math.max(0, Math.min(list.length - 1, n))];
            if (!el) return;
            e.preventDefault();
            setStop(el.dataset.mnavItem);
            el.focus();
        };
        const cur = list[i];
        if (e.key === "ArrowDown") go(i + 1);
        else if (e.key === "ArrowUp") go(i - 1);
        else if (e.key === "Home") go(0);
        else if (e.key === "End") go(list.length - 1);
        else if (e.key === "ArrowRight" && cur.dataset.mnavSection && cur.getAttribute("aria-expanded") === "false") {
            e.preventDefault();
            setOpenId(cur.dataset.mnavSection);
        } else if (e.key === "ArrowLeft") {
            const sec = cur.dataset.mnavSection || cur.dataset.mnavParent;
            if (!sec) return;
            e.preventDefault();
            if (cur.dataset.mnavParent) go(list.findIndex((n) => n.dataset.mnavSection === sec));
            else if (openId === sec) setOpenId(null);
        }
    };

    // picking a page changes the route, which closes the sheet (a ref, so changing the namespace
    // in the sheet re-rendering the top bar with a new onClose does not close it)
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;
    const first = useRef(true);
    useEffect(() => {
        if (first.current) {
            first.current = false;
            return;
        }
        onCloseRef.current();
    }, [pathname]);

    // the stop defaults to the current page's link, else the first section button
    const here = sections.flatMap((x) => x.items).find((i) => pathname === i.to || pathname.startsWith(`${i.to}/`));
    const hereOpen = here && sections.find((x) => x.id === openId)?.items.includes(here);
    // The stop must name an item that is rendered: collapsing a section removes its links, so a stop
    // on one of them falls back to that section's button (else the first), never to "no tab stop".
    const rendered = new Set(sections.flatMap((x) => [`s:${x.id}`, ...(x.id === openId ? x.items.map((i) => `l:${i.key}`) : [])]));
    const wanted = stop ?? (hereOpen ? `l:${here.key}` : `s:${sections[0]?.id}`);
    const parentOf = sections.find((x) => x.items.some((i) => `l:${i.key}` === wanted));
    const tabStop = rendered.has(wanted) ? wanted : parentOf && rendered.has(`s:${parentOf.id}`) ? `s:${parentOf.id}` : `s:${sections[0]?.id}`;

    return (
        <>
            <div className="mnav-backdrop" aria-hidden="true" onClick={() => closeAndRestore(false)} />
            <div ref={sheetRef} className="mnav" data-testid={NAV.mobile} role="dialog" aria-modal="true" aria-label={t("nav:topbar.menu")}>
                <div className="mnav-head">
                    <span>{t("nav:topbar.menu")}</span>
                    <button ref={closeRef} type="button" className="ic" aria-label={t("nav:topbar.closeMenu")} onClick={() => closeAndRestore(true)}>
                        <X size={18} aria-hidden="true" />
                    </button>
                </div>
                <div className="mnav-scope" data-testid="nav-mobile-scope">
                    {active && (
                        <Link to="/fleet" className="mnav-cluster" data-state={active.state || "unknown"}>
                            <i aria-hidden="true" />
                            {active.label || active.name}
                        </Link>
                    )}
                    <label className="sr-only" htmlFor="mnav-namespace-select">
                        {t("nav:topbar.namespace")}
                    </label>
                    <select id="mnav-namespace-select" className="ns-switch" value={namespace} onChange={(e) => setNamespace(e.target.value)} title={t("nav:topbar.namespaceScope")}>
                        {!restricted && <option value={ALL_NAMESPACES}>{t("nav:topbar.allNamespaces")}</option>}
                        {nsOptions.map((n) => (
                            <option key={n} value={n}>
                                {n}
                            </option>
                        ))}
                    </select>
                </div>
                <nav aria-label={t("nav:topbar.sections")} className="mnav-body" onKeyDown={onListKey}>
                    {sections.map((s) => (
                        <div key={s.id}>
                            <button
                                type="button"
                                data-testid={NAV.mobileSection(s.id)}
                                className="mnav-section"
                                aria-expanded={openId === s.id}
                                aria-controls={`mnav-list-${s.id}`}
                                data-mnav-item={`s:${s.id}`}
                                data-mnav-section={s.id}
                                tabIndex={tabStop === `s:${s.id}` ? 0 : -1}
                                onFocus={() => setStop(`s:${s.id}`)}
                                onClick={() => setOpenId(openId === s.id ? null : s.id)}
                            >
                                {s.label}
                                <ChevronDown size={16} aria-hidden="true" data-open={openId === s.id ? "true" : undefined} />
                            </button>
                            {openId === s.id && (
                                <ul className="mnav-list" id={`mnav-list-${s.id}`}>
                                    {s.items.map(({ to, key, label }) => (
                                        <li key={to}>
                                            <Link
                                                to={to}
                                                data-testid={NAV.link(key)}
                                                data-mnav-item={`l:${key}`}
                                                data-mnav-parent={s.id}
                                                tabIndex={tabStop === `l:${key}` ? 0 : -1}
                                                onFocus={() => setStop(`l:${key}`)}
                                                aria-current={pathname === to || pathname.startsWith(`${to}/`) ? "page" : undefined}
                                            >
                                                {label}
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    ))}
                </nav>
            </div>
        </>
    );
}
