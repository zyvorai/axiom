// Row density of every table (comfortable | compact), remembered in this browser.
const KEY = "axiom-density";

export function getDensity() {
    try {
        return localStorage.getItem(KEY) === "compact" ? "compact" : "comfortable";
    } catch {
        return "comfortable";
    }
}

export function applyDensity(d = getDensity()) {
    document.documentElement.dataset.density = d;
}

export function setDensity(d) {
    try {
        localStorage.setItem(KEY, d);
    } catch {
        /* private mode: the choice lasts for this page only */
    }
    applyDensity(d);
    window.dispatchEvent(new Event("axiom:density"));
}
