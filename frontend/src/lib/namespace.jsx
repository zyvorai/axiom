import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, NAMESPACE_KEY, selectNamespace } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { pickNamespace } from "@/lib/namespaceScope.mjs";
import { useUrlState } from "@/lib/urlState";

export const ALL_NAMESPACES = "all";

const NamespaceContext = createContext({
    namespace: ALL_NAMESPACES,
    namespaces: [],
    setNamespace: () => {},
    restricted: false,
});

function readStored() {
    try {
        return localStorage.getItem(NAMESPACE_KEY) || ALL_NAMESPACES;
    } catch {
        return ALL_NAMESPACES;
    }
}

/**
 * The cluster-wide namespace the whole console is scoped to (top-bar selector). Persisted in the
 * browser. Pages default their own namespace filter to it; a page can still override it through
 * its own `?ns=` URL parameter (see useNamespaceFilter), and choosing a namespace in the top bar
 * clears that override so the choice takes effect everywhere.
 */
export function NamespaceProvider({ children }) {
    const navigate = useNavigate();
    const [chosen, setNs] = useState(readStored);
    const [listed, setNamespaces] = useState([]);
    // A namespace-restricted account is always on one of its own namespaces.
    const allowed = useAuth().user?.namespaces;
    const restricted = !!allowed?.length;
    const namespace = restricted ? pickNamespace(allowed, chosen) : chosen;
    const namespaces = useMemo(() => (restricted ? [...allowed].sort() : listed), [restricted, allowed, listed]);
    if (restricted) selectNamespace(namespace);

    useEffect(() => {
        let alive = true;
        api
            .get("/namespaces")
            .then((r) => {
                if (!alive) return;
                const names = (Array.isArray(r.data) ? r.data : []).map((n) => n.name).filter(Boolean);
                setNamespaces([...new Set(names)].sort());
            })
            .catch(() => {});
        return () => {
            alive = false;
        };
    }, []);

    const setNamespace = useCallback(
        (next) => {
            const v = next || ALL_NAMESPACES;
            if (restricted && !allowed.includes(v)) return;
            if (restricted) selectNamespace(v);
            setNs(v);
            try {
                localStorage.setItem(NAMESPACE_KEY, v);
            } catch {
                /* private mode — applies for this session only */
            }
            const sp = new URLSearchParams(window.location.search);
            if (sp.has("ns")) {
                sp.delete("ns");
                const qs = sp.toString();
                navigate({ pathname: window.location.pathname, search: qs ? `?${qs}` : "" }, { replace: true });
            }
        },
        [navigate, restricted, allowed]
    );

    const value = useMemo(() => ({ namespace, namespaces, setNamespace, restricted }), [namespace, namespaces, setNamespace, restricted]);
    return <NamespaceContext.Provider value={value}>{children}</NamespaceContext.Provider>;
}

export const useNamespace = () => useContext(NamespaceContext);

/**
 * A page's namespace filter: the `?ns=` URL parameter if present, otherwise the global selection.
 * Returns [namespace, setNamespace, knownNamespaces, globalNamespace]; "all" means every namespace.
 */
export function useNamespaceFilter() {
    const { namespace: global, namespaces, setNamespace, restricted } = useNamespace();
    const [ns, setNs] = useUrlState("ns", global);
    // A restricted account has one scope at a time, so that what a page fetches
    // and what it filters on cannot differ: its filter is the top-bar selector.
    if (restricted) return [global, setNamespace, namespaces, global];
    return [ns, setNs, namespaces, global];
}

/** What a create form's namespace field starts as. */
export function useFormNamespace() {
    const { namespace, restricted } = useNamespace();
    return restricted ? namespace : "default";
}
