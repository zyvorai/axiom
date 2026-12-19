import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { api } from "@/lib/api";
import { NAV_ITEMS, NAV_SECTIONS, navChildren, navHint, navLabel, navSectionLabel, resolveIcon } from "@/constants/navItems";

/**
 * Every page of the top-bar navigation, grouped into its sections and translated:
 * [{ id, label, items: [{ to, key, label, hint, icon, children }] }]. Plugin pages
 * (GET /plugins) join the "Extensions" section; empty sections are left out.
 * Shared by the section panels and the phone menu so the two always list the same pages.
 */
export function useNavItems() {
    const { t } = useTranslation();
    const [plugins, setPlugins] = useState([]);

    useEffect(() => {
        api.get("/plugins").then((r) => setPlugins(r.data || [])).catch(() => setPlugins([]));
    }, []);

    return useMemo(() => {
        const items = [
            ...NAV_ITEMS.map((i) => ({ ...i, label: navLabel(t, i), hint: navHint(t, i), children: navChildren(t, i) })),
            ...plugins.map((p) => ({
                to: `/plugins/${p.name}`,
                label: p.displayName,
                hint: "",
                icon: resolveIcon(p.icon),
                key: `plugin-${p.name}`,
                section: "extensions",
                children: [],
            })),
        ];
        return NAV_SECTIONS.map((id) => ({
            id,
            label: navSectionLabel(t, id),
            items: items.filter((i) => (i.section || "extensions") === id),
        })).filter((s) => s.items.length > 0);
    }, [t, plugins]);
}
