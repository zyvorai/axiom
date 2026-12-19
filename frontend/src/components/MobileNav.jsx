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
    const { namespace, namespaces, setNamespace } = useNamespace();
    const nsOptions = [...new Set([...namespaces, ...(namespace !== ALL_NAMESPACES ? [namespace] : [])])].sort();

    useEffect(() => {
        closeRef.current?.focus();
        const onKey = (e) => {
            if (e.key === "Escape") onClose();
        };
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, [onClose]);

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

    return (
        <>
            <div className="mnav-backdrop" aria-hidden="true" onClick={onClose} />
            <div className="mnav" data-testid={NAV.mobile} role="dialog" aria-modal="true" aria-label={t("nav:topbar.menu")}>
                <div className="mnav-head">
                    <span>{t("nav:topbar.menu")}</span>
                    <button ref={closeRef} type="button" className="ic" aria-label={t("nav:topbar.closeMenu")} onClick={onClose}>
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
                        <option value={ALL_NAMESPACES}>{t("nav:topbar.allNamespaces")}</option>
                        {nsOptions.map((n) => (
                            <option key={n} value={n}>
                                {n}
                            </option>
                        ))}
                    </select>
                </div>
                <nav aria-label={t("nav:topbar.sections")} className="mnav-body">
                    {sections.map((s) => (
                        <div key={s.id}>
                            <button
                                type="button"
                                data-testid={NAV.mobileSection(s.id)}
                                className="mnav-section"
                                aria-expanded={openId === s.id}
                                onClick={() => setOpenId(openId === s.id ? null : s.id)}
                            >
                                {s.label}
                                <ChevronDown size={16} aria-hidden="true" data-open={openId === s.id ? "true" : undefined} />
                            </button>
                            {openId === s.id && (
                                <ul className="mnav-list">
                                    {s.items.map(({ to, key, label }) => (
                                        <li key={to}>
                                            <Link
                                                to={to}
                                                data-testid={NAV.link(key)}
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
