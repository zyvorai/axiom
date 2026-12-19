import { useCallback, useEffect, useState } from "react";

// Pages the person pinned with the star in a page header; shown at the top of every navigation
// panel. Stored in this browser, like the Recent list (lib/recent.js) that sits next to them.
const KEY = "axiom-pinned-pages";
const MAX = 8;
const EVENT = "axiom:pins";

export function getPins() {
    try {
        const v = JSON.parse(localStorage.getItem(KEY) || "[]");
        return Array.isArray(v) ? v.filter((r) => r && typeof r.to === "string" && typeof r.label === "string") : [];
    } catch {
        return [];
    }
}

function save(list) {
    try {
        localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX)));
    } catch {
        /* private mode: the pin lasts until reload */
    }
    window.dispatchEvent(new Event(EVENT));
}

export function isPinned(to) {
    return getPins().some((p) => p.to === to);
}

/** Pins `to` (or unpins it when already pinned). Returns the new state. */
export function togglePin(to, label) {
    const pins = getPins();
    if (pins.some((p) => p.to === to)) {
        save(pins.filter((p) => p.to !== to));
        return false;
    }
    save([...pins, { to, label }]);
    return true;
}

/** The pinned pages, kept in step with other components and other tabs. */
export function usePins() {
    const [pins, setPins] = useState(getPins);
    const refresh = useCallback(() => setPins(getPins()), []);
    useEffect(() => {
        window.addEventListener(EVENT, refresh);
        window.addEventListener("storage", refresh);
        return () => {
            window.removeEventListener(EVENT, refresh);
            window.removeEventListener("storage", refresh);
        };
    }, [refresh]);
    return pins;
}
