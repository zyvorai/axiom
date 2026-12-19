import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { NAV } from "@/constants/testIds";
import { sectionForPath } from "@/constants/navItems";
import { useAlertsCount } from "@/lib/alerts";
import { useNavItems } from "@/lib/useNavItems";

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
    // the section opened by a click (not hover): only a second click closes that one
    const clicked = useRef(null);
    const buttons = useRef(new Map());
    const active = sectionForPath(sections.flatMap((s) => s.items.map((i) => ({ ...i, section: s.id }))), pathname);

    // a route change (including picking a page) closes the panel
    useEffect(() => {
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
                            data-testid={NAV.section(s.id)}
                            className="snav-tab"
                            data-active={active === s.id ? "true" : undefined}
                            data-open={open === s.id ? "true" : undefined}
                            aria-expanded={open === s.id}
                            aria-controls="snav-panel"
                            onMouseEnter={() => openNow(s.id)}
                            onClick={() => {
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
                    <div id="snav-panel" data-testid={NAV.panel} className="snav-panel" role="region" aria-label={t("nav:topbar.sectionPages", { section: section.label })}>
                        <div className="snav-inner">
                            <p className="snav-title">{section.label}</p>
                            <ul className="snav-grid">
                                {section.items.map(({ to, label, hint, icon: Icon, key, children }) => {
                                    const cnt = countFor(key);
                                    const here = pathname === to || pathname.startsWith(`${to}/`);
                                    return (
                                        <li key={to} className="snav-item">
                                            <Link to={to} data-testid={NAV.link(key)} className="snav-link" aria-current={here ? "page" : undefined}>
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
                                                            <Link to={c.to}>{c.label}</Link>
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
