// The kubectl command that shows the object a detail page is about, for "Copy kubectl command".
// Returns null on pages that are not a single resource.
const KINDS = {
    pods: "pod",
    services: "service",
    configmaps: "configmap",
    secrets: "secret",
    jobs: "job",
    cronjobs: "cronjob",
    vms: "virtualmachine",
};

export function kubectlFor(pathname) {
    const p = pathname.split("/").filter(Boolean).map(decodeURIComponent);
    const [root, a, b, c] = p;
    if (root === "nodes" && a && !b) return { target: a, cmd: `kubectl get node ${a} -o yaml` };
    if (root === "namespaces" && a && !b) return { target: a, cmd: `kubectl get namespace ${a} -o yaml` };
    if (root === "workloads" && a && b && c) return { target: c, cmd: `kubectl -n ${a} get ${b.toLowerCase()} ${c} -o yaml` };
    if (KINDS[root] && a && b && !c) return { target: b, cmd: `kubectl -n ${a} get ${KINDS[root]} ${b} -o yaml` };
    return null;
}
