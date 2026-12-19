# Get started with Axiom

A hands-on tour. In about fifteen minutes you will run Axiom, sign in, look around,
restart an application, find out why something is unhealthy, and see what changed.
Then you will point it at a real cluster.

You do not need a Kubernetes cluster for parts 1 to 3. Axiom ships a **demo mode**
with fake but realistic data (three clusters, workloads, nodes, events, alerts), so
you can try everything without touching anything real.

| | What you do | Time |
|---|---|---|
| [Part 1](#part-1-run-axiom-locally) | Build and run Axiom in demo mode | 5 min |
| [Part 2](#part-2-sign-in-and-find-your-way-around) | Sign in and learn the layout | 3 min |
| [Part 3](#part-3-five-things-to-try) | Restart an app, diagnose a problem, read the timeline, install a chart, use ⌘K | 10 min |
| [Part 4](#part-4-connect-a-real-cluster) | Install on k3s or Kubernetes with Helm | 5 min |
| [Part 5](#part-5-make-it-yours) | Users, SSO, backups, upgrades | as needed |

## Part 1: Run Axiom locally

You need **Go** (the version in [`go.mod`](https://github.com/zyvorai/axiom/blob/main/go.mod))
and **Node 22 or newer** (CI uses 24) to build from source. Release archives are published on
the [Releases page](https://github.com/zyvorai/axiom/releases) when a version is tagged.
Check there first: if a binary for your platform is attached you can skip the build and go
straight to the `AXIOM_MODE=demo` line.

```bash
git clone https://github.com/zyvorai/axiom.git
cd axiom

./scripts/sync-ui.sh                       # builds the React UI into internal/ui/dist/
go build -o bin/zyvor-axiom ./cmd/zyvor-axiom

AXIOM_MODE=demo AXIOM_USERNAME=demo AXIOM_PASSWORD=demo AXIOM_ADDR=:5090 ./bin/zyvor-axiom
```

Axiom is one Go binary with the console embedded. There is nothing else to install and no
database to set up. Open **<http://localhost:5090>**.

> **Heads up.** Demo mode is for trying Axiom out. It listens on plain HTTP and uses the
> well-known `demo` / `demo` account. Do not expose it. For a real install see
> [Part 4](#part-4-connect-a-real-cluster).

## Part 2: Sign in and find your way around

The sign-in screen has two steps, like an Apple ID: first the username, then the password.
In demo mode there is a **Fill demo / demo** link under the form that fills both for you.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="ux/dark-login.webp">
  <img src="ux/light-login.webp" alt="The Axiom sign-in screen: a large headline, a preview of the cluster overview and the sign-in card" width="1440" height="900">
</picture>

After signing in you land on the **Overview**: the cluster's health ring, tiles for nodes,
pods, workloads and VMs, CPU and memory charts, a node heatmap and the latest changes.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="ux/dark-overview.webp">
  <img src="ux/light-overview.webp" alt="The Axiom overview: cluster health ring, node, pod, workload and VM tiles, CPU and memory charts and recent changes" width="1440" height="1180">
</picture>

The layout is the same on every page:

- **Top bar.** The cluster you are looking at, a namespace filter, search (**⌘K** or **Ctrl K**),
  **Connect** (in demo mode it reminds you that you are looking at sample data), notifications,
  the theme toggle and your account menu.
- **Section tabs.** Grouped by what you are doing: *Cluster*, *Workloads*, *Network*, *Storage*,
  *Config*, *Observe* and *Admin*. Each tab opens a panel of its pages (hover or click it; press
  Escape to close). On a phone the tabs become a menu button.
- **Page header.** What this page is, then its filters and actions.

Every page is also reachable from the **⌘K** palette: press it and start
typing the name of a page, a workload or a pod.

## Part 3: Five things to try

### 1. See your applications, not just objects

Open **Workloads**. Axiom shows what you run (Deployments, StatefulSets, DaemonSets,
CronJobs) with desired, ready and available counts and a health badge. A health bar on top
tells you how many are fully ready. Use the search box or the namespace and kind filters to
narrow the list.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="ux/dark-workloads.webp">
  <img src="ux/light-workloads.webp" alt="The Workloads page: a health summary and a table of applications with ready counts and health badges" width="1440" height="900">
</picture>

Click the **⋯** menu on a row. You can **Restart**, **Scale**, **Stop** and **Start**
(stop remembers the replica count and start restores it), open the **rollout** dialog to
see revision history and **undo**, or delete. Try **Restart** on `checkout`: Axiom patches the
Pod template, and the row shows the rollout progressing.

### 2. Find out why something is unhealthy

`otel-collector` is shown as **Degraded**. Open **Health check** from the **Observe** tab. Axiom
inspects pods, services, volumes, ingresses, autoscalers and nodes and lists findings by
severity, each with a plain-English explanation and a suggested fix. In the demo you will
see a crash-looping container, a certificate that expires soon and an autoscaler pointing at
a workload that does not exist.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="ux/dark-health-check.webp">
  <img src="ux/light-health-check.webp" alt="The Health check page: a critical crash-looping container and several warnings, each with an explanation" width="1440" height="900">
</picture>

For a single pod that will not start, open it from **Pods**: the detail page explains in
words what is blocking it, built from scheduling conditions, events and container states.
From there you can read **logs**, open an interactive **terminal** and look at **events**.

### 3. Ask what changed

Open **Timeline**. Kubernetes events, Axiom audit entries, alerts and rollout revisions
are merged into one feed that you can filter by source, namespace and time range. When
something broke at 14:05, this is where you look first. Every workload also has a
**What changed** tab with the same view narrowed to it.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="ux/dark-timeline.webp">
  <img src="ux/light-timeline.webp" alt="The Timeline page: a merged feed of rollouts, events and alerts with severity badges" width="1440" height="900">
</picture>

### 4. Install a Helm chart

Open **Ops → Helm**. **Releases** lists what is installed (with rollback and uninstall);
**Catalog** browses chart repositories and installs a chart, with a form for its values.
Installs run as a Job under Axiom's own ServiceAccount, so a chart can never do more than
Axiom is allowed to do.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="ux/dark-helm.webp">
  <img src="ux/light-helm.webp" alt="Ops, Helm tab: installed releases with chart, revision and status" width="1440" height="900">
</picture>

The same **Ops** page also holds GitOps (Argo CD and Flux), agents, identity, the audit log,
access review ("who can delete Secrets in this namespace?"), webhooks, accelerators, cost and
a readiness report.

### 5. Work from the keyboard

Press **⌘K** (**Ctrl K** on Windows and Linux), type `check` and open the `checkout`
workload. Press **/** to jump to a page's search box, **g** then **w** to go to Workloads
(**g o**, **g p**, **g n**, **g e** and **g l** go to Overview, Pods, Namespaces, Events and
Logs), and **?** for the full list. Save a filtered list as a **View** with the **Views**
button in the page header and come back to it in one click.

You have now used the main loop of Axiom: **find an app, see its health, act on it, and see
what changed.** Everything else is a variation.

## Part 4: Connect a real cluster

For a real cluster you need `kubectl` configured against it, [Helm](https://helm.sh/docs/intro/install/) 3
and cluster-admin access (Axiom's installer creates a namespace and a ServiceAccount with a
per-group RBAC allowlist, never a wildcard).

```bash
git clone https://github.com/zyvorai/axiom.git && cd axiom

helm install axiom deploy/helm/axiom \
  --set auth.username=admin \
  --set auth.password='replace-with-a-strong-password'

kubectl -n axiom-system get pods -w
```

When the pod is `Running`, open `https://<any-node-ip>:30590`. The certificate is
self-signed, so accept the warning once. Sign in with the username and password you set.
Axiom refuses to start outside demo mode while the password is still `demo`, on purpose.

If something does not come up:

```bash
kubectl -n axiom-system logs deploy/axiom
curl -k https://<any-node-ip>:30590/api/v1/health
```

Next steps for a production install, in order:

1. Put Axiom behind a real certificate: Ingress or Gateway API. See [Quickstart](QUICKSTART.md).
2. Walk the [production checklist](DEPLOYMENT.md) and change every lab default.
3. Read the [limitations](GAPS.md) so you know what has and has not been verified on real clusters.

## Part 5: Make it yours

| I want to… | Where |
|---|---|
| Add teammates with roles (`admin`, `operator`, `viewer`), restrict a viewer to namespaces | **Users** under the **Admin** tab |
| Require two-factor sign-in | `AXIOM_REQUIRE_MFA` (see [Deployment](DEPLOYMENT.md)) |
| Sign in with Okta, Entra, Google or another IdP | OIDC or SAML through Helm values (`oidc.*`) or environment variables, with group-to-role mapping: [Quickstart](QUICKSTART.md), [Deployment](DEPLOYMENT.md) |
| Manage more than one cluster | **Settings → Clusters**, then switch from the top bar; **Fleet** shows all of them |
| Get alerts in Slack or a webhook | **Settings → Integrations**, **Ops → Webhooks** |
| See cost per namespace and workload | **Ops → Cost** (set `AXIOM_PROMETHEUS_URL` for better numbers) |
| Know whether a drain or upgrade is safe | **Ops → Readiness** (backup coverage, blocking PodDisruptionBudgets, deprecated APIs) |
| Back up Axiom itself | [Backup and restore](BACKUP-RESTORE.md) |
| Script against it | [API reference](API.md) |

## Where to go next

- [Quickstart](QUICKSTART.md): the install options in one page.
- [Deployment](DEPLOYMENT.md): TLS, ingress, the k3s lab flow, and the production checklist.
- [Architecture](ARCHITECTURE.md): how the binary, providers and auth fit together.
- [API reference](API.md): every endpoint, role and response shape.
- Something wrong or missing? [Open an issue](https://github.com/zyvorai/axiom/issues).
