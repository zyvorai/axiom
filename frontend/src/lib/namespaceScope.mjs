// Namespace-restricted accounts are refused by the server unless a request
// names one of their namespaces. These rules add it to what the console sends.
// The server does the enforcing; this only keeps the pages working.

const ALL = "all";
const READ_LIKE_POSTS = new Set(["/ai/ask"]);

/** The namespace a restricted account is on: `wanted` if it is one of theirs. */
export function pickNamespace(allowed, wanted) {
    return allowed.includes(wanted) ? wanted : allowed[0];
}

/**
 * The axios config to send for an account limited to `allowed` (empty means
 * unrestricted, and the config is returned untouched). Reads that name no
 * namespace, or "all", get the selected one. Writes get the namespace in their
 * own body; without one they are left alone, so a write's target is never guessed.
 */
export function scopeRequest(config, allowed, selected) {
    if (!allowed?.length) return config;
    const [path, query = ""] = String(config.url || "").split("?");
    const inUrl = new URLSearchParams(query);
    const params = { ...(config.params || {}) };
    const given = params.namespace ?? inUrl.get("namespace");
    const missing = !given || given === ALL;

    const method = String(config.method || "get").toLowerCase();
    const reads = method === "get" || (method === "post" && READ_LIKE_POSTS.has(path));
    let namespace = null;
    if (reads) {
        if (missing) namespace = pickNamespace(allowed, selected);
    } else if (missing && typeof config.data?.namespace === "string" && config.data.namespace) {
        namespace = config.data.namespace;
    }
    if (namespace === null) return config;

    inUrl.delete("namespace");
    const rest = inUrl.toString();
    return { ...config, url: rest ? `${path}?${rest}` : path, params: { ...params, namespace } };
}
