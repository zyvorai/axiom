<div align="center">

<img src="site/favicon.svg" alt="" width="84" height="84">

# Axiom

### Run Kubernetes like a private cloud.

One Go binary. One console. Applications first, Pods one click away.

[![CI](https://github.com/zyvorai/axiom/actions/workflows/ci.yml/badge.svg)](https://github.com/zyvorai/axiom/actions/workflows/ci.yml)
[![License: Zyvor Production 2.0](https://img.shields.io/badge/License-Zyvor%20Production%202.0-orange.svg)](LICENSE)
[![Go](https://img.shields.io/badge/Go-one%20binary-00ADD8?logo=go&logoColor=white)](go.mod)
[![k3s](https://img.shields.io/badge/k3s%20%C2%B7%20Kubernetes-326CE5?logo=kubernetes&logoColor=white)](docs/DEPLOYMENT.md)

[**Get started**](docs/TUTORIAL.md) &nbsp;·&nbsp; [Documentation](https://zyvorai.github.io/axiom/docs/) &nbsp;·&nbsp; [Website](https://zyvorai.github.io/axiom/) &nbsp;·&nbsp; [Book a demo](https://zyvor.dev/schedule?utm_source=github&utm_medium=axiom&utm_campaign=readme_hero)

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/ux/dark-overview.webp"><img src="docs/ux/light-overview.webp" alt="Axiom overview: a cluster health ring, node, pod, workload and VM tiles, CPU and memory charts and recent changes"></picture>

</div>

---

## Works with

Kubernetes and k3s are the targets. Axiom reads from or connects to
[Helm](docs/ARCHITECTURE.md), [Prometheus](docs/DEPLOYMENT.md), [Argo CD](docs/ARCHITECTURE.md),
[Flux](docs/ARCHITECTURE.md), [Cilium](docs/ARCHITECTURE.md), [Gateway API](docs/ARCHITECTURE.md),
[KubeVirt](docs/DEPLOYMENT.md), [Velero](docs/BACKUP-RESTORE.md), [KEDA](docs/ARCHITECTURE.md),
[Karpenter](docs/API.md), [OpenCost](docs/DEPLOYMENT.md), [Trivy Operator](docs/ARCHITECTURE.md),
[Kyverno](docs/DEPLOYMENT.md), [cert-manager](docs/API.md), [Keycloak](docs/ARCHITECTURE.md),
NVIDIA GPUs, [PostgreSQL](docs/ARCHITECTURE.md), [Slack](docs/ARCHITECTURE.md),
[Ollama](docs/DEPLOYMENT.md), Anthropic and OpenAI-compatible APIs, and Google Cloud, AWS and Azure
billing (experimental, for the actual-cost view). The same list, with logos, is on the
[website](https://zyvorai.github.io/axiom/#works-with) and in the app under Getting Started.

<sub>Product names and logos belong to their owners; shown to indicate compatibility, no endorsement implied.</sub>

## Try it in two minutes

Axiom has a demo mode with realistic fake data, so you can look around without a cluster.
You need Go and Node 22 or newer.

```bash
git clone https://github.com/zyvorai/axiom.git && cd axiom
./scripts/sync-ui.sh                                  # builds the console into the binary
go build -o bin/zyvor-axiom ./cmd/zyvor-axiom
AXIOM_MODE=demo AXIOM_USERNAME=demo AXIOM_PASSWORD=demo AXIOM_ADDR=:5090 ./bin/zyvor-axiom
```

Open <http://localhost:5090> and use **Fill demo / demo** on the sign-in screen. The
[**fifteen-minute tutorial**](docs/TUTORIAL.md) walks you through what to try first.

## Install on a cluster

You need `kubectl` against your cluster and Helm 3. No Go or Node toolchain.

```bash
helm install axiom deploy/helm/axiom \
  --set auth.username=admin \
  --set auth.password='replace-with-a-strong-password'

kubectl -n axiom-system get pods -w
```

Then open `https://<any-node-ip>:30590` (accept the self-signed certificate once) and sign
in. A real certificate, OIDC or SAML, and the production checklist are in the
[Quickstart](docs/QUICKSTART.md) and the [Deployment guide](docs/DEPLOYMENT.md).

---

## What it looks like

<table>
<tr>
<td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/ux/dark-workloads.webp"><img src="docs/ux/light-workloads.webp" alt="Workloads: a health summary and a table of applications"></picture><br><sub><b>Workloads.</b> Your applications, with health, scale and rollout actions.</sub></td>
<td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/ux/dark-health-check.webp"><img src="docs/ux/light-health-check.webp" alt="Health check: findings with severity and a suggested fix"></picture><br><sub><b>Health check.</b> What is wrong, in plain English, with a fix.</sub></td>
</tr>
<tr>
<td><picture><source media="(prefers-color-scheme: dark)" srcset="docs/ux/dark-timeline.webp"><img src="docs/ux/light-timeline.webp" alt="Timeline: events, audit entries, alerts and rollouts in one feed"></picture><br><sub><b>Timeline.</b> Everything that changed, in one feed.</sub></td>
<td><picture><source media="(prefers-color-scheme: dark)" srcset="docs/ux/dark-nodes.webp"><img src="docs/ux/light-nodes.webp" alt="Nodes: capacity, status and cordon, drain and taint actions"></picture><br><sub><b>Nodes.</b> Capacity, cordon, drain and taints.</sub></td>
</tr>
<tr>
<td><picture><source media="(prefers-color-scheme: dark)" srcset="docs/ux/dark-fleet.webp"><img src="docs/ux/light-fleet.webp" alt="Fleet: every cluster's health, nodes, pods and CPU and memory"></picture><br><sub><b>Fleet.</b> Every cluster at a glance, one click to switch.</sub></td>
<td><picture><source media="(prefers-color-scheme: dark)" srcset="docs/ux/dark-security.webp"><img src="docs/ux/light-security.webp" alt="Security: vulnerability, misconfiguration and policy results per workload"></picture><br><sub><b>Security.</b> Trivy and Kyverno results per workload.</sub></td>
</tr>
</table>

---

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

The complete page-by-page list is in [docs/customer/PAGE_INDEX.md](docs/customer/PAGE_INDEX.md).

## How it fits together

```text
                  Browser  ·  scripts / CI
                         |  HTTPS  (Basic / OIDC / SAML / LDAP)
                         v
        +------------------------------------------+
        |           zyvor-axiom  (one Go binary)    |
        |  React UI (embedded)  +  /api/v1  (100+)  |
        |  auth · roles · audit · multi-cluster     |
        +--------+-----------------+----------------+
                 |                 |
        client-go (in-cluster      |  optional integrations
        ServiceAccount, or         |  Atlas · PacketWolf · Postgres
        kubeconfig contexts)       |  OIDC · Slack/webhook · Argo/Flux
                 v                 v
          k3s / Kubernetes     your tools
```

The ServiceAccount gets a per-group RBAC allowlist, never a wildcard. Axiom's own RBAC UI can
create namespaced Roles but deliberately cannot touch ClusterRoles. Details:
[Architecture](docs/ARCHITECTURE.md) · [Security posture](docs/COMPLIANCE.md).

## Workload semantics

Axiom treats lifecycle the way Kubernetes does, instead of pretending a Pod is a VM.

| Action | What actually happens |
|---|---|
| **Stop** | Saves replicas in `axiom.zyvor.dev/last-replicas`, then scales to zero |
| **Start** | Restores the saved replica count |
| **Restart** | Patches the Pod template with `axiom.zyvor.dev/restarted-at` |
| **Evict Pod** | Uses the Eviction API, so PDBs are respected |
| **Drain Node** | Skips DaemonSet and `kube-system` Pods, evicts the rest |

## Security

- **Roles enforced in middleware**, before any handler: `viewer` gets `403` on every `POST`, `PUT`, `PATCH` and `DELETE`. Viewers can be restricted to namespaces.
- **SSO**: OIDC and SAML with group-to-role mapping; LDAP through the same sign-in form.
- **Two-factor (TOTP)** with recovery codes, and sign-out-everywhere per account.
- **Audit log** persisted across restarts.
- **Helm installs run as a Job** under Axiom's own ServiceAccount with no shell interpolation of user input, so a chart cannot exceed Axiom's RBAC.
- **AI is opt-in** and never sees Secret values.

The production checklist and the lab-mode defaults you must change are in
[Deployment](docs/DEPLOYMENT.md). Report issues through [SECURITY.md](SECURITY.md).

---

## Documentation

| Start | Understand | Operate |
|---|---|---|
| [**Get started** (tutorial)](docs/TUTORIAL.md) | [Architecture](docs/ARCHITECTURE.md) | [Backup and restore](docs/BACKUP-RESTORE.md) |
| [Quickstart](docs/QUICKSTART.md) | [API reference](docs/API.md) | [Compliance](docs/COMPLIANCE.md) |
| [Deployment](docs/DEPLOYMENT.md) | [Roadmap](docs/ROADMAP.md) | [Known limitations](docs/GAPS.md) |
| [Plans and licensing](docs/SUBSCRIPTION-MODEL.md) | [Design system](docs/DESIGN-SYSTEM.md) | [Verification checklist](docs/VERIFICATION.md) |

Also: [customer guides](docs/customer/README.md) · [Changelog](CHANGELOG.md) · the same docs as a [website](https://zyvorai.github.io/axiom/docs/).

## Build and test

```text
cmd/zyvor-axiom/    server entrypoint          frontend/    React console source (Vite, edit here)
internal/api/       HTTP API and realtime      scripts/     dev, deploy and site helpers
internal/auth/      auth middleware            deploy/      Helm chart and k8s manifests
internal/platform/  demo + Kubernetes providers e2e/        Playwright suites
```

```bash
go test ./cmd/... ./internal/...                                          # demo build
go test -modfile=go.production.mod -tags kubernetes ./internal/...        # real provider, fake clientsets
cd frontend && npm run lint                                               # design, a11y, i18n and JS lint
cd e2e && npx playwright test                                             # against a running demo server
```

<details>
<summary><b>Build the production Kubernetes binary</b></summary>

```bash
go mod download -modfile=go.production.mod
./scripts/sync-ui.sh   # builds frontend/ into internal/ui/dist/ (generated, gitignored)
go build -modfile=go.production.mod -tags kubernetes -o bin/zyvor-axiom-kubernetes ./cmd/zyvor-axiom
KUBECONFIG=$HOME/.kube/config AXIOM_MODE=kubernetes ./bin/zyvor-axiom-kubernetes
```

Only the `kubernetes`-tagged build registers the interactive terminal WebSocket and Pod
`resources`. The frontend needs Node 22 or newer (CI and the Dockerfile use 24).
</details>

Fake clientsets do not reproduce API-server validation, admission, server-side apply or real
drain semantics, and the cloud billing clients are verified only against fixtures. What a
passing run does and does not prove: [docs/GAPS.md](docs/GAPS.md), [e2e/README.md](e2e/README.md).

---

## License

**Free, with no order** ([Axiom Free Use Addendum](FREE-USE-ADDENDUM.md)): evaluate on any number of nodes for 60 days (no production use), or run up to 3 nodes, production included. This applies where other text here says a paid order is needed.

Source-available under the **[Zyvor Production Licence v2.0](LICENSE)**.

- **Trial:** a 30-day trial is available on request from sales@zyvor.dev (a paid evaluation Order at no charge); production and any other use needs a paid Order under the Zyvor Production Licence v2.0.
- **Production use needs a commercial license** from Zyvor AI Labs Private Limited, INR 19,999 per node per year including 18% GST in India, or USD 202 per node per year excluding tax elsewhere (team and volume: INR 14,999 / USD 151 per node, minimum 10 nodes = INR 149,990 / USD 1,513, by invoice); a 30-day trial key is available for production evaluation: production clusters, customer workloads, SaaS, managed services, OEM and redistribution. See [SUBSCRIPTION-MODEL](docs/SUBSCRIPTION-MODEL.md) or buy or get a quote at [zyvor.dev/buy](https://zyvor.dev/buy?utm_source=github&utm_medium=axiom&utm_campaign=readme_footer#axiom) or contact [sales@zyvor.dev](mailto:sales@zyvor.dev). Prices: INR incl. 18% GST in India; US dollars excl. tax elsewhere (VAT, GST or sales tax added where applicable). Pay online by UPI, card or netbanking where a buy page exists; international cards work (charged in rupees). Orders of USD 5,000 or more and quotes are invoiced in USD through Skydo. Custom pricing: contact [sales@zyvor.dev](mailto:sales@zyvor.dev).
