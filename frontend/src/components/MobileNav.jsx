import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronDown, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { NAV } from "@/constants/testIds";
import { sectionForPath } from "@/constants/navItems";
import { useNavItems } from "@/lib/useNavItems";

/** The phone and tablet navigation: the same sections as the top bar, as a list in a sheet. */
export default function MobileNav({ onClose }) {
    const { t } = useTranslation();
    const sections = useNavItems();
    const { pathname } = useLocation();
    const [openId, setOpenId] = useState(() => sectionForPath(sections.flatMap((s) => s.items.map((i) => ({ ...i, section: s.id }))), pathname));
    const closeRef = useRef(null);

    useEffect(() => {
        closeRef.current?.focus();
        const onKey = (e) => {
            if (e.key === "Escape") onClose();
        };
        document.addEventListener("keydown", onKey);
        return () => document.removeEventListener("keydown", onKey);
    }, [onClose]);

    // picking a page changes the route, which closes the sheet
    const first = useRef(true);
    useEffect(() => {
        if (first.current) {
            first.current = false;
            return;
        }
        onClose();
    }, [pathname, onClose]);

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
