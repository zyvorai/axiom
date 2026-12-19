// Technologies Axiom really works with. Every entry has code or docs behind it (evidence is the
// file that implements it); an entry with an `icon` gets its glyph, the rest are text-only chips
// because simple-icons has no mark for them (never an invented one). Doc links point at the
// repository's docs. No entry implies a partnership, certification or endorsement.
const DOCS = "https://github.com/zyvorai/axiom/blob/main/docs/";

export const INTEGRATIONS = [
    { id: "kubernetes", name: "Kubernetes", icon: "kubernetes", doc: "DEPLOYMENT.md", group: "platform" },
    { id: "k3s", name: "k3s", icon: "k3s", doc: "DEPLOYMENT.md", group: "platform" },
    { id: "helm", name: "Helm", icon: "helm", doc: "ARCHITECTURE.md", group: "platform" },
    { id: "gateway-api", name: "Gateway API", doc: "ARCHITECTURE.md", group: "platform" },
    { id: "kubevirt", name: "KubeVirt", doc: "DEPLOYMENT.md", group: "platform" },
    { id: "cilium", name: "Cilium", icon: "cilium", doc: "ARCHITECTURE.md", group: "platform" },
    { id: "argo-cd", name: "Argo CD", icon: "argo", doc: "ARCHITECTURE.md", group: "delivery" },
    { id: "flux", name: "Flux", icon: "flux", doc: "ARCHITECTURE.md", group: "delivery" },
    { id: "velero", name: "Velero", doc: "BACKUP-RESTORE.md", group: "delivery" },
    { id: "keda", name: "KEDA", doc: "ARCHITECTURE.md", group: "delivery" },
    { id: "karpenter", name: "Karpenter", doc: "API.md", group: "delivery" },
    { id: "prometheus", name: "Prometheus", icon: "prometheus", doc: "DEPLOYMENT.md", group: "observe" },
    { id: "opencost", name: "OpenCost", doc: "DEPLOYMENT.md", group: "observe" },
    { id: "trivy", name: "Trivy Operator", icon: "trivy", doc: "ARCHITECTURE.md", group: "security" },
    { id: "kyverno", name: "Kyverno", doc: "DEPLOYMENT.md", group: "security" },
    { id: "cert-manager", name: "cert-manager", doc: "API.md", group: "security" },
    { id: "keycloak", name: "Keycloak", icon: "keycloak", doc: "ARCHITECTURE.md", group: "security" },
    { id: "nvidia", name: "NVIDIA GPU", icon: "nvidia", doc: "API.md", group: "platform" },
    { id: "postgresql", name: "PostgreSQL", icon: "postgresql", doc: "ARCHITECTURE.md", group: "integrations" },
    { id: "slack", name: "Slack", doc: "ARCHITECTURE.md", group: "integrations" },
    { id: "ollama", name: "Ollama", icon: "ollama", doc: "DEPLOYMENT.md", group: "integrations" },
    { id: "anthropic", name: "Anthropic", icon: "anthropic", doc: "ARCHITECTURE.md", group: "integrations" },
    { id: "openai", name: "OpenAI-compatible", doc: "ARCHITECTURE.md", group: "integrations" },
    { id: "gcp", name: "Google Cloud", icon: "googlecloud", doc: "ARCHITECTURE.md", group: "billing", note: "billing" },
    { id: "aws", name: "AWS", doc: "ARCHITECTURE.md", group: "billing", note: "billing" },
    { id: "azure", name: "Azure", doc: "ARCHITECTURE.md", group: "billing", note: "billing" },
].map((i) => ({ ...i, href: DOCS + i.doc }));
