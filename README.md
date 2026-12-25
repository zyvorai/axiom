<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/social/axiom-banner-dark.png">
  <img src="docs/social/axiom-banner-light.png" width="840" alt="Axiom: Run Kubernetes like a private cloud. One Go binary. One console.">
</picture>

[![CI](https://github.com/zyvorai/axiom/actions/workflows/ci.yml/badge.svg)](https://github.com/zyvorai/axiom/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/zyvorai/axiom?label=release&color=0071e3)](https://github.com/zyvorai/axiom/releases)
[![License: Zyvor Production Licence v2.0](https://img.shields.io/badge/license-Zyvor_Production_Licence_v2.0-0071e3)](LICENSE)

[Quickstart](#quickstart) &nbsp;·&nbsp; [Documentation](https://zyvorai.github.io/axiom/docs/) &nbsp;·&nbsp; [Tutorial](docs/TUTORIAL.md) &nbsp;·&nbsp; [Website](https://zyvorai.github.io/axiom/)

</div>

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

| Feature | What it does |
|---|---|
| **Applications first** | Deployments, StatefulSets, DaemonSets, CronJobs and Jobs, with start, stop, restart, scale, rollout history and undo. A diff review comes before any Apply. |
| **Troubleshooting** | A plain-English "why is this pod not running", a health check with suggested fixes, and a Timeline of events, audit entries, alerts and rollouts. |
| **Day-2 operations** | Exec, logs and evict; cordon and drain; HPA, VPA and KEDA; quotas and PDBs; a Readiness page before upgrades. [Feature tour](docs/FEATURE-TOUR.md) |
| **Network, storage and VMs** | Services, Ingresses, Gateway API and NetworkPolicy; PVCs, VolumeSnapshots and Velero; KubeVirt lifecycle and snapshots. |
| **Fleet** | Every cluster's health, latency, nodes, pods, CPU and memory, with one-click switching. |
| **Ops hub** | Helm, Argo CD and Flux, cost by namespace and workload (invoice reconciliation is experimental), audit with CSV export, RBAC and webhooks. |
| **One small binary** | A single Go binary with the React console embedded, installed by one Helm chart. No database is required. |

[Every page of the console](docs/customer/PAGE_INDEX.md) &nbsp;·&nbsp; [Screenshots](docs/SCREENSHOTS.md) &nbsp;·&nbsp; [Works with](docs/INTEGRATIONS.md)

## How it works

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

## License

**Free, with no order** ([Axiom Free Use Addendum](FREE-USE-ADDENDUM.md)): evaluate on any number of nodes for 60 days (no production use), or run up to 3 nodes, production included. This applies where other text here says a paid order is needed.

Source-available under the **[Zyvor Production Licence v2.0](LICENSE)**.

- **Evaluation:** Under the [Free Use Addendum](FREE-USE-ADDENDUM.md), evaluation is free for 60 days on any number of nodes (no production use), and use on up to 3 nodes for your own internal operations, production included, is free; beyond that a paid Order is needed.
- **Production use beyond 3 nodes (see the [Free Use Addendum](FREE-USE-ADDENDUM.md)) needs a commercial license** from Zyvor AI Labs Private Limited, INR 19,999 per node per year including 18% GST in India, or USD 202 per node per year excluding tax elsewhere (team and volume: INR 14,999 / USD 151 per node, minimum 10 nodes = INR 149,990 / USD 1,513, by invoice); a 30-day trial key is available for production evaluation: production clusters, customer workloads, SaaS, managed services, OEM and redistribution. See [SUBSCRIPTION-MODEL](docs/SUBSCRIPTION-MODEL.md) or buy or get a quote at [zyvor.dev/buy](https://zyvor.dev/buy?utm_source=github&utm_medium=axiom&utm_campaign=readme_footer#axiom) or contact [sales@zyvor.dev](mailto:sales@zyvor.dev). Prices: INR incl. 18% GST in India; US dollars excl. tax elsewhere (VAT, GST or sales tax added where applicable). Pay online by UPI, card or netbanking where a buy page exists; international cards work (charged in rupees). Orders of USD 5,000 or more and quotes are invoiced in USD through Skydo. Custom pricing: contact [sales@zyvor.dev](mailto:sales@zyvor.dev).
