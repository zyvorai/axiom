<div align="center">

<img src="docs/assets/hero.svg" width="100%" alt="Axiom: Run Kubernetes like a private cloud. One Go binary. One console.">

[![CI](https://github.com/zyvorai/axiom/actions/workflows/ci.yml/badge.svg)](https://github.com/zyvorai/axiom/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/zyvorai/axiom?label=release&color=0071e3)](https://github.com/zyvorai/axiom/releases)
[![License: Zyvor Production Licence v2.0](https://img.shields.io/badge/license-Zyvor_Production_Licence_v2.0-0071e3)](LICENSE)

[Quickstart](#quickstart) &nbsp;·&nbsp; [Documentation](https://zyvorai.github.io/axiom/docs/) &nbsp;·&nbsp; [Tutorial](docs/TUTORIAL.md) &nbsp;·&nbsp; [Website](https://zyvorai.github.io/axiom/)

</div>

**Operate your cluster from one console that ships as one binary.**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/ux/dark-overview.webp">
  <img alt="Axiom overview: a cluster health ring, node, pod, workload and VM tiles, CPU and memory charts and recent changes." src="docs/ux/light-overview.webp">
</picture>

## Quickstart

Demo mode runs on realistic fake data, so you need no cluster. It needs Go and Node 22 or newer.

```bash
git clone https://github.com/zyvorai/axiom.git && cd axiom
./scripts/sync-ui.sh                                  # builds the console into the binary
go build -o bin/zyvor-axiom ./cmd/zyvor-axiom
AXIOM_MODE=demo AXIOM_USERNAME=demo AXIOM_PASSWORD=demo AXIOM_ADDR=:5090 ./bin/zyvor-axiom
```

Open <http://localhost:5090> and use **Fill demo / demo** on the sign-in screen.

To install on a cluster you need `kubectl` and Helm 3, and no Go or Node toolchain:

```bash
helm install axiom deploy/helm/axiom \
  --set auth.username=admin \
  --set auth.password='replace-with-a-strong-password'

kubectl -n axiom-system get pods -w
```

Then open `https://<any-node-ip>:30590`, accept the self-signed certificate once and sign in.
A real certificate, OIDC or SAML, and the production checklist are in the
[Quickstart guide](docs/QUICKSTART.md) and the [Deployment guide](docs/DEPLOYMENT.md).

## What you get

<table>
<tr>
<td width="33%" valign="top">

**Applications first**

Deployments, StatefulSets, DaemonSets, CronJobs and Jobs, with start, stop, restart, scale, rollout history and undo. A diff review comes before any Apply.

</td>
<td width="33%" valign="top">

**Troubleshooting**

A plain-English "why is this pod not running", a health check with suggested fixes, and a Timeline of events, audit entries, alerts and rollouts.

</td>
<td width="33%" valign="top">

**Day-2 operations**

Exec, logs and evict; cordon and drain; HPA, VPA and KEDA; quotas and PDBs; a Readiness page before upgrades. [Feature tour](docs/FEATURE-TOUR.md)

</td>
</tr>
<tr>
<td width="33%" valign="top">

**Network, storage and VMs**

Services, Ingresses, Gateway API and NetworkPolicy; PVCs, VolumeSnapshots and Velero; KubeVirt lifecycle and snapshots.

</td>
<td width="33%" valign="top">

**Fleet**

Every cluster's health, latency, nodes, pods, CPU and memory, with one-click switching.

</td>
<td width="33%" valign="top">

**Ops hub**

Helm, Argo CD and Flux, cost by namespace and workload (invoice reconciliation is experimental), audit with CSV export, RBAC and webhooks.

</td>
</tr>
<tr>
<td width="33%" valign="top">

**One small binary**

A single Go binary with the React console embedded, installed by one Helm chart. No database is required.

</td>
</tr>
</table>

[Every page of the console](docs/customer/PAGE_INDEX.md) &nbsp;·&nbsp; [Screenshots](docs/SCREENSHOTS.md) &nbsp;·&nbsp; [Works with](docs/INTEGRATIONS.md)

## How it works

```mermaid
flowchart TD
  U([Browser · scripts / CI]) -- "HTTPS (Basic / OIDC / SAML / LDAP)" --> B
  subgraph B [zyvor-axiom, one Go binary]
    UI[Embedded React UI] --> API["/api/v1<br/>auth · roles · audit · multi-cluster"]
  end
  API -- "client-go (ServiceAccount or kubeconfig contexts)" --> K[(k3s / Kubernetes)]
  API -. optional .-> I[Atlas · PacketWolf · Postgres<br/>OIDC · Slack/webhook · Argo/Flux]
```

The ServiceAccount gets a per-group RBAC allowlist, never a wildcard. Axiom's own RBAC UI can
create namespaced Roles but deliberately cannot touch ClusterRoles. Details:
[Architecture](docs/ARCHITECTURE.md) · [Security posture](docs/COMPLIANCE.md).

## Security

- **Roles enforced in middleware**, before any handler: `viewer` gets `403` on every `POST`, `PUT`, `PATCH` and `DELETE`. Viewers can be restricted to namespaces.
- **SSO**: OIDC and SAML with group-to-role mapping; LDAP through the same sign-in form.
- **Two-factor (TOTP)** with recovery codes, and sign-out-everywhere per account.
- **Audit log** persisted across restarts.
- **Helm installs run as a Job** under Axiom's own ServiceAccount with no shell interpolation of user input, so a chart cannot exceed Axiom's RBAC.
- **AI is opt-in** and never sees Secret values.

The production checklist and the lab-mode defaults you must change are in
[Deployment](docs/DEPLOYMENT.md). Report issues through [SECURITY.md](SECURITY.md).

## Documentation

| Topic | Pages |
|---|---|
| **Start** | [Tutorial](docs/TUTORIAL.md) · [Quickstart](docs/QUICKSTART.md) · [Deployment](docs/DEPLOYMENT.md) · [Plans and licensing](docs/SUBSCRIPTION-MODEL.md) |
| **Understand** | [Architecture](docs/ARCHITECTURE.md) · [API reference](docs/API.md) · [Feature tour](docs/FEATURE-TOUR.md) · [Roadmap](docs/ROADMAP.md) · [Design system](docs/DESIGN-SYSTEM.md) |
| **Operate** | [Backup and restore](docs/BACKUP-RESTORE.md) · [Compliance](docs/COMPLIANCE.md) · [Known limitations](docs/GAPS.md) · [Verification checklist](docs/VERIFICATION.md) |
| **More** | [Customer guides](docs/customer/README.md) · [Build and test](docs/DEVELOPMENT.md) · [Changelog](CHANGELOG.md) · [Documentation website](https://zyvorai.github.io/axiom/docs/) |

## Licence

**Free** on up to 3 nodes for your own use, production included.\
**Free to evaluate** for 60 days on any number of nodes (not for production).\
**Anything else** needs a paid order: [pricing](https://zyvor.dev/pricing) · sales@zyvor.dev

Source-available under the [Zyvor Production Licence v2.0](LICENSE) with the
[Free Use Addendum](FREE-USE-ADDENDUM.md). Those files are the terms; this is a summary.
Earlier releases keep the licence they shipped with.

A 30-day trial key is available from sales@zyvor.dev.
