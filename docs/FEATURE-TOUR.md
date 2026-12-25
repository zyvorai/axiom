# Feature tour

What Axiom does, and how it treats workload lifecycle.

[Back to the README](../README.md)

## Why Axiom

| When this happens… | Axiom gives you… |
|---|---|
| Your team thinks in apps, not Pods | An application-first Workloads view with start, stop, restart, scale, rollout history and undo |
| An upgrade or drain is coming | A Readiness page: namespaces without a recent Velero backup, PodDisruptionBudgets that will stall a drain, and a removed or deprecated API check |
| A pod will not start | A plain-English "why is this pod not running", built from scheduling conditions, events and container states |
| Something broke and nobody knows what changed | A Timeline of events, audit entries, alerts and rollouts, and a *What changed* tab on every workload |
| You run more than one cluster | Fleet: every cluster's health, latency, nodes, pods and CPU and memory, with one-click switching |
| You need a shell or logs now | Live log tail and a real terminal over WebSocket, with no `kubectl` on the laptop |
| Helm and GitOps live in other tools | Chart install and rollback, plus Argo CD and Flux creation and sync, in the same console |
| Cloud bills are a surprise | Cost by namespace and workload, budgets, rightsizing and (experimental) invoice reconciliation |
| Not everyone should change things | `admin`, `operator` and `viewer` roles, namespace-restricted viewers, two-factor sign-in and an audit log |

Axiom is deliberately small to run: a single Go binary with the React console embedded,
installed by one Helm chart. No database is required.

## What you get

| | |
|---|---|
| **Run** | Deployments, StatefulSets, DaemonSets, CronJobs and Jobs. A *Run workload* wizard (form, natural-language intent, or YAML validate-and-apply), bulk restart and delete, a diff review before any Apply. |
| **Operate** | Pods with exec, logs and evict; Nodes with cordon, uncordon, drain and taints; Autoscaling (HPA, VPA, KEDA); Quotas, Limits and PDBs. |
| **Network** | Services, Ingresses and Gateway API, NetworkPolicy list, create and delete, and a live eBPF/Cilium flow panel when configured. |
| **Storage** | PVCs by StorageClass, PersistentVolumes, Backups (VolumeSnapshots and Velero), and the optional Atlas control plane. |
| **Virtual machines** | KubeVirt lifecycle (start, stop, migrate), snapshots, clones, exports and restores. |
| **Understand** | Health check, Timeline, Security reports, a resource graph per workload, an Access review ("who can delete Secrets here?"), and opt-in *Explain with AI* with redacted, previewed payloads. |
| **Ops hub** | Helm, GitOps, Agents, Identity, Audit with CSV export, RBAC, Webhooks, Cost, and Readiness. |
| **Everywhere** | ⌘K command palette, saved views, keyboard shortcuts, a notification inbox, light and dark themes, and English, Deutsch, Español, Français, Português, Italiano, 日本語 and 简体中文. |

The complete page-by-page list is in [docs/customer/PAGE_INDEX.md](customer/PAGE_INDEX.md).

## Workload semantics

Axiom treats lifecycle the way Kubernetes does, instead of pretending a Pod is a VM.

| Action | What actually happens |
|---|---|
| **Stop** | Saves replicas in `axiom.zyvor.dev/last-replicas`, then scales to zero |
| **Start** | Restores the saved replica count |
| **Restart** | Patches the Pod template with `axiom.zyvor.dev/restarted-at` |
| **Evict Pod** | Uses the Eviction API, so PDBs are respected |
| **Drain Node** | Skips DaemonSet and `kube-system` Pods, evicts the rest |
