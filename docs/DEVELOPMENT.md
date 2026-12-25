# Build and test

Repository layout, tests and the production build.

[Back to the README](../README.md)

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
passing run does and does not prove: [docs/GAPS.md](GAPS.md), [e2e/README.md](../e2e/README.md).
