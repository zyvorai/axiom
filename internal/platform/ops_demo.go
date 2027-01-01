package platform

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"sort"
	"strings"
	"sync"
	"time"
)

var (
	demoSecretsMu sync.Mutex
	demoSecrets   = map[string]SecretDetail{
		"default/app-config": {
			Namespace: "default", Name: "app-config", Type: "Opaque", Age: "5d",
			Keys:   []SecretKeyInfo{{Key: "API_KEY", Size: 32}, {Key: "DB_URL", Size: 48}},
			Values: map[string]string{"API_KEY": "demo-api-key-xxxxxxxx", "DB_URL": "postgres://demo:demo@db:5432/app"},
			Labels: map[string]string{"app": "edge"},
		},
		"platform/tls-ingress": {
			Namespace: "platform", Name: "tls-ingress", Type: "kubernetes.io/tls", Age: "12d",
			Keys:   []SecretKeyInfo{{Key: "tls.crt", Size: 1200}, {Key: "tls.key", Size: 1700}},
			Values: map[string]string{"tls.crt": "-----BEGIN CERT-----", "tls.key": "-----BEGIN KEY-----"},
		},
	}
	demoBackupsMu sync.Mutex
	demoBackups   = []BackupSnapshot{
		{Namespace: "default", Name: "edge-api-data-snap", PVC: "edge-api-data", Ready: true, Status: "Ready", VolumeSnapshotClass: "csi-rbd", Age: "2d"},
		{Namespace: "data", Name: "postgres-nightly", PVC: "postgres-data", Ready: true, Status: "Ready", VolumeSnapshotClass: "csi-rbd", Age: "18h"},
		{Namespace: "platform", Name: "obs-wal-snap", PVC: "obs-wal", Ready: false, Status: "Pending", VolumeSnapshotClass: "csi-rbd", Age: "10m"},
	}
)

func secretKey(ns, name string) string { return ns + "/" + name }

func (d *DemoProvider) ListSecrets(ctx context.Context, ns string) ([]SecretSummary, error) {
	demoSecretsMu.Lock()
	defer demoSecretsMu.Unlock()
	out := make([]SecretSummary, 0, len(demoSecrets))
	for _, s := range demoSecrets {
		if ns != "" && ns != "all" && s.Namespace != ns {
			continue
		}
		keys := make([]string, 0, len(s.Keys))
		for _, k := range s.Keys {
			keys = append(keys, k.Key)
		}
		out = append(out, SecretSummary{
			Namespace: s.Namespace, Name: s.Name, Type: s.Type,
			Keys: keys, KeyCount: len(keys), Age: s.Age,
		})
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Namespace == out[j].Namespace {
			return out[i].Name < out[j].Name
		}
		return out[i].Namespace < out[j].Namespace
	})
	return out, nil
}

func (d *DemoProvider) GetSecret(ctx context.Context, ns, name string, includeValues bool) (SecretDetail, error) {
	demoSecretsMu.Lock()
	defer demoSecretsMu.Unlock()
	s, ok := demoSecrets[secretKey(ns, name)]
	if !ok {
		return SecretDetail{}, fmt.Errorf("secret %s/%s not found", ns, name)
	}
	out := SecretDetail{
		Namespace: s.Namespace, Name: s.Name, Type: s.Type,
		Keys: append([]SecretKeyInfo(nil), s.Keys...), Labels: s.Labels, Age: s.Age,
	}
	if includeValues {
		out.Values = map[string]string{}
		for k, v := range s.Values {
			out.Values[k] = v
		}
	}
	return out, nil
}

func (d *DemoProvider) CreateSecret(ctx context.Context, req CreateSecretRequest) (SecretDetail, error) {
	if req.Namespace == "" || req.Name == "" {
		return SecretDetail{}, fmt.Errorf("namespace and name are required")
	}
	if len(req.Data) == 0 && len(req.Keys) == 0 {
		return SecretDetail{}, fmt.Errorf("at least one data/keys entry is required") // same rule as the Kubernetes provider
	}
	typ := req.Type
	if typ == "" {
		typ = "Opaque"
	}
	entries := map[string]string{}
	for k, v := range req.Data {
		entries[k] = v
	}
	for k, v := range req.Keys { // alias accepted from Aether-style clients
		if _, exists := entries[k]; !exists {
			entries[k] = v
		}
	}
	keys := make([]SecretKeyInfo, 0, len(entries))
	values := map[string]string{}
	for k, v := range entries {
		keys = append(keys, SecretKeyInfo{Key: k, Size: len(v)})
		values[k] = v
	}
	sort.Slice(keys, func(i, j int) bool { return keys[i].Key < keys[j].Key })
	detail := SecretDetail{
		Namespace: req.Namespace, Name: req.Name, Type: typ,
		Keys: keys, Values: values, Labels: req.Labels, Age: "now",
	}
	demoSecretsMu.Lock()
	defer demoSecretsMu.Unlock()
	key := secretKey(req.Namespace, req.Name)
	if _, exists := demoSecrets[key]; exists {
		return SecretDetail{}, fmt.Errorf("secret %s/%s already exists", req.Namespace, req.Name)
	}
	demoSecrets[key] = detail
	return detail, nil
}

func (d *DemoProvider) DeleteSecret(ctx context.Context, ns, name string) error {
	demoSecretsMu.Lock()
	defer demoSecretsMu.Unlock()
	key := secretKey(ns, name)
	if _, ok := demoSecrets[key]; !ok {
		return fmt.Errorf("secret %s/%s not found", ns, name)
	}
	delete(demoSecrets, key)
	return nil
}

func (d *DemoProvider) ListBackups(ctx context.Context, ns string) ([]BackupSnapshot, error) {
	demoBackupsMu.Lock()
	defer demoBackupsMu.Unlock()
	out := make([]BackupSnapshot, 0, len(demoBackups))
	for _, b := range demoBackups {
		if ns == "" || ns == "all" || b.Namespace == ns {
			out = append(out, b)
		}
	}
	return out, nil
}

func (d *DemoProvider) CreateBackup(ctx context.Context, req CreateBackupRequest) (BackupSnapshot, error) {
	if req.Namespace == "" || req.Name == "" || req.PVC == "" {
		return BackupSnapshot{}, fmt.Errorf("namespace, name, and pvc are required")
	}
	snap := BackupSnapshot{
		Namespace: req.Namespace, Name: req.Name, PVC: req.PVC,
		Ready: true, Status: "Ready",
		VolumeSnapshotClass: req.VolumeSnapshotClass,
		Age:                 "now",
	}
	if snap.VolumeSnapshotClass == "" {
		snap.VolumeSnapshotClass = "csi-rbd"
	}
	demoBackupsMu.Lock()
	defer demoBackupsMu.Unlock()
	for _, existing := range demoBackups {
		if existing.Namespace == req.Namespace && existing.Name == req.Name {
			return BackupSnapshot{}, fmt.Errorf("backup %s/%s already exists", req.Namespace, req.Name)
		}
	}
	demoBackups = append(demoBackups, snap)
	return snap, nil
}

func (d *DemoProvider) RestoreBackup(ctx context.Context, req RestoreBackupRequest) (Volume, error) {
	if req.Namespace == "" || req.SnapshotName == "" || req.PVCName == "" {
		return Volume{}, fmt.Errorf("namespace, snapshotName, and pvcName are required")
	}
	demoBackupsMu.Lock()
	found := false
	for _, b := range demoBackups {
		if b.Namespace == req.Namespace && b.Name == req.SnapshotName {
			found = true
			break
		}
	}
	demoBackupsMu.Unlock()
	if !found {
		return Volume{}, fmt.Errorf("snapshot %s/%s not found", req.Namespace, req.SnapshotName)
	}
	size := req.Size
	if size == "" {
		size = "10Gi"
	}
	sc := req.StorageClass
	if sc == "" {
		sc = "zyvor-rbd-prod"
	}
	modes := "ReadWriteOnce"
	if len(req.AccessModes) > 0 {
		modes = strings.Join(req.AccessModes, ",")
	}
	vol := Volume{
		Namespace: req.Namespace, Name: req.PVCName, Status: "Bound",
		Capacity: size, StorageClass: sc, AccessModes: modes, Age: "now",
	}
	d.mu.Lock()
	d.extraVolumes = append(d.extraVolumes, vol)
	d.mu.Unlock()
	return vol, nil
}

var (
	demoHelmMu sync.Mutex
	// demoHelmMaxRev remembers the highest revision a demo release has reached, so a rollback
	// leaves the later revisions in its history (as real Helm does) and can be rolled forward again.
	demoHelmMaxRev   = map[string]int{}
	demoHelmReleases = map[string]HelmRelease{
		"ingress-nginx/ingress-nginx": {Name: "ingress-nginx", Namespace: "ingress-nginx", Status: "deployed", Chart: "ingress-nginx-4.11.0", Revision: 3, Age: "45d"},
		"monitoring/prometheus":       {Name: "prometheus", Namespace: "monitoring", Status: "deployed", Chart: "kube-prometheus-stack-61.2.0", Revision: 7, Age: "22d"},
		"cert-manager/cert-manager":   {Name: "cert-manager", Namespace: "cert-manager", Status: "deployed", Chart: "cert-manager-v1.15.1", Revision: 2, Age: "60d"},
	}
)

func (d *DemoProvider) ListHelmReleases(ctx context.Context, ns string) ([]HelmRelease, error) {
	demoHelmMu.Lock()
	defer demoHelmMu.Unlock()
	out := make([]HelmRelease, 0, len(demoHelmReleases))
	for _, r := range demoHelmReleases {
		if ns == "" || ns == "all" || r.Namespace == ns {
			out = append(out, r)
		}
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Namespace == out[j].Namespace {
			return out[i].Name < out[j].Name
		}
		return out[i].Namespace < out[j].Namespace
	})
	return out, nil
}

var (
	demoGitOpsMu sync.Mutex
	demoGitOps   = map[string]GitOpsItem{
		"argocd/platform-apps":  {Kind: "Application", Namespace: "argocd", Name: "platform-apps", Status: "Synced", Source: "https://github.com/zyvorai/platform.git", Age: "14d", Health: "Healthy", Sync: "Synced", Revision: "a1b2c3d", CanSync: true, CanEdit: true},
		"argocd/tenant-apps":    {Kind: "ApplicationSet", Namespace: "argocd", Name: "tenant-apps", Status: "Healthy", Source: "list generator → Applications", Age: "7d", Health: "Healthy", CanSync: false, CanEdit: false},
		"flux-system/apps":      {Kind: "Kustomization", Namespace: "flux-system", Name: "apps", Status: "Ready", Source: "GitRepository/flux-system", Age: "9d", Health: "Ready", Sync: "Ready", Revision: "main@sha1:deadbee", CanSync: true, CanEdit: true},
		"monitoring/prometheus": {Kind: "HelmRelease", Namespace: "monitoring", Name: "prometheus", Status: "Ready", Source: "HelmRepository/prometheus-community", Age: "22d", Health: "Ready", Sync: "Ready", CanSync: true, CanEdit: true},
		// Non-cascading delete rows (gitops_delete_demo.go): no Argo finalizer / prune off.
		"argocd/docs-site":  {Kind: "Application", Namespace: "argocd", Name: "docs-site", Status: "Synced", Source: "https://github.com/zyvorai/docs.git", Age: "5d", Health: "Healthy", Sync: "Synced", CanSync: true, CanEdit: true},
		"flux-system/infra": {Kind: "Kustomization", Namespace: "flux-system", Name: "infra", Status: "Ready", Source: "GitRepository/flux-system", Age: "9d", Health: "Ready", Sync: "Ready", CanSync: true, CanEdit: true},
	}
)

func (d *DemoProvider) ListGitOps(ctx context.Context) ([]GitOpsItem, error) {
	demoGitOpsMu.Lock()
	defer demoGitOpsMu.Unlock()
	out := make([]GitOpsItem, 0, len(demoGitOps))
	for _, g := range demoGitOps {
		out = append(out, g)
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Namespace == out[j].Namespace {
			return out[i].Name < out[j].Name
		}
		return out[i].Namespace < out[j].Namespace
	})
	return out, nil
}

func (d *DemoProvider) TriggerGitOpsSync(ctx context.Context, kind, ns, name string) error {
	if kind == "ApplicationSet" {
		return NewStatusError(http.StatusUnprocessableEntity, fmt.Errorf("ApplicationSet cannot be synced; sync the generated Applications instead"))
	}
	demoGitOpsMu.Lock()
	defer demoGitOpsMu.Unlock()
	key := ns + "/" + name
	g, ok := demoGitOps[key]
	if !ok || g.Kind != kind {
		return fmt.Errorf("%s %s/%s not found", kind, ns, name)
	}
	if kind == "Application" {
		g.Status = "Synced"
		g.Sync = "Synced"
	} else {
		g.Status = "Ready"
		g.Sync = "Ready"
	}
	demoGitOps[key] = g
	return nil
}

// CreateGitOpsApp validates and renders the request like the real provider,
// then records the application in the in-memory store so ListGitOps shows it.
func (d *DemoProvider) CreateGitOpsApp(ctx context.Context, req GitOpsCreateRequest) (GitOpsCreateResult, error) {
	plan, err := buildGitOps(req)
	if err != nil {
		return GitOpsCreateResult{}, err
	}
	app := plan.Objects[len(plan.Objects)-1]
	item := GitOpsItem{Kind: app.Kind, Namespace: app.Namespace, Name: app.Name, Status: "Ready", Health: "Ready", Sync: "Ready", Age: "0s", CanSync: true, CanEdit: true}
	switch plan.Engine {
	case GitOpsEngineArgoCD:
		item.Status = "Synced"
		item.Health = "Healthy"
		item.Sync = "Synced"
		item.Source = req.Source.RepoURL
		if req.Source.Chart != "" {
			item.Source += ":" + req.Source.Chart
		} else if p, _ := cleanGitOpsPath(req.Source.Path); p != "." {
			item.Source += ":" + p
		}
	default:
		item.Source = plan.Objects[0].Kind + "/" + plan.Objects[0].Name
	}
	demoGitOpsMu.Lock()
	defer demoGitOpsMu.Unlock()
	key := app.Namespace + "/" + app.Name
	if existing, ok := demoGitOps[key]; ok {
		return GitOpsCreateResult{}, NewStatusError(http.StatusConflict,
			fmt.Errorf("%s %s already exists", existing.Kind, key))
	}
	demoGitOps[key] = item
	demoRecordGitOpsObjects(plan.Objects)
	return GitOpsCreateResult{OK: true, Created: plan.refs(), Warnings: plan.Warnings}, nil
}

func (d *DemoProvider) ListAlerts(ctx context.Context, ns string) (AlertsResponse, error) {
	events, _ := d.ListEvents(ctx, ns)
	warnings := make([]Event, 0)
	for _, e := range events {
		if strings.EqualFold(e.Type, "Warning") {
			warnings = append(warnings, e)
		}
	}
	rules := []PrometheusRuleSummary{
		{Namespace: "monitoring", Name: "kubernetes-apps", Groups: 4, Age: "22d"},
		{Namespace: "monitoring", Name: "node-exporter", Groups: 2, Age: "22d"},
	}
	if ns != "" && ns != "all" {
		filtered := rules[:0]
		for _, r := range rules {
			if r.Namespace == ns {
				filtered = append(filtered, r)
			}
		}
		rules = filtered
	}
	managers := []AlertmanagerSummary{
		{Namespace: "monitoring", Name: "kube-prometheus-alertmanager", Version: "v0.27.0", Replicas: 1, Ready: true, Age: "22d"},
	}
	managers = filterNS(ns, managers, func(a AlertmanagerSummary) string { return a.Namespace })
	return AlertsResponse{Warnings: warnings, Rules: rules, Alertmanagers: managers}, nil
}

var (
	demoRBACMu sync.Mutex
	demoRoles  = map[string]RBACRoleSummary{
		"default/app-editor":  {Namespace: "default", Name: "app-editor", Rules: 5, Age: "15d"},
		"platform/ops-reader": {Namespace: "platform", Name: "ops-reader", Rules: 3, Age: "20d"},
	}
	demoRoleBindings = map[string]RBACBindingSummary{
		"default/app-editor-binding":  {Namespace: "default", Name: "app-editor-binding", RoleRef: "Role/app-editor", Subjects: 2, Age: "15d"},
		"platform/ops-reader-binding": {Namespace: "platform", Name: "ops-reader-binding", RoleRef: "Role/ops-reader", Subjects: 1, Age: "20d"},
	}
)

func (d *DemoProvider) ListRBAC(ctx context.Context, ns string) (RBACSummary, error) {
	demoRBACMu.Lock()
	defer demoRBACMu.Unlock()
	summary := RBACSummary{
		ClusterRoles: []RBACRoleSummary{
			{Name: "cluster-admin", Rules: 1, Age: "120d"},
			{Name: "zyvor-axiom", Rules: 8, Age: "30d"},
			{Name: "view", Rules: 12, Age: "120d"},
		},
		ClusterRoleBindings: []RBACBindingSummary{
			{Name: "zyvor-axiom", RoleRef: "ClusterRole/zyvor-axiom", Subjects: 1, Age: "30d"},
			{Name: "cluster-admin", RoleRef: "ClusterRole/cluster-admin", Subjects: 2, Age: "120d"},
		},
		Roles:        []RBACRoleSummary{},
		RoleBindings: []RBACBindingSummary{},
	}
	for _, r := range demoRoles {
		if ns == "" || ns == "all" || r.Namespace == ns {
			summary.Roles = append(summary.Roles, r)
		}
	}
	for _, b := range demoRoleBindings {
		if ns == "" || ns == "all" || b.Namespace == ns {
			summary.RoleBindings = append(summary.RoleBindings, b)
		}
	}
	return summary, nil
}

func (d *DemoProvider) CreateRole(ctx context.Context, req CreateRoleRequest) (RBACRoleSummary, error) {
	if req.Namespace == "" || req.Name == "" {
		return RBACRoleSummary{}, fmt.Errorf("namespace and name are required")
	}
	if len(req.Rules) == 0 {
		return RBACRoleSummary{}, fmt.Errorf("at least one rule is required")
	}
	role := RBACRoleSummary{Namespace: req.Namespace, Name: req.Name, Rules: len(req.Rules), Age: "now"}
	demoRBACMu.Lock()
	defer demoRBACMu.Unlock()
	key := req.Namespace + "/" + req.Name
	if _, exists := demoRoles[key]; exists {
		return RBACRoleSummary{}, fmt.Errorf("role %s/%s already exists", req.Namespace, req.Name)
	}
	demoRoles[key] = role
	return role, nil
}

func (d *DemoProvider) DeleteRole(ctx context.Context, ns, name string) error {
	demoRBACMu.Lock()
	defer demoRBACMu.Unlock()
	key := ns + "/" + name
	if _, ok := demoRoles[key]; !ok {
		return fmt.Errorf("role %s/%s not found", ns, name)
	}
	delete(demoRoles, key)
	return nil
}

func (d *DemoProvider) CreateRoleBinding(ctx context.Context, req CreateRoleBindingRequest) (RBACBindingSummary, error) {
	if req.Namespace == "" || req.Name == "" || req.RoleName == "" {
		return RBACBindingSummary{}, fmt.Errorf("namespace, name, and roleName are required")
	}
	if len(req.Subjects) == 0 {
		return RBACBindingSummary{}, fmt.Errorf("at least one subject is required")
	}
	binding := RBACBindingSummary{
		Namespace: req.Namespace, Name: req.Name, RoleRef: "Role/" + req.RoleName,
		Subjects: len(req.Subjects), Age: "now",
	}
	demoRBACMu.Lock()
	defer demoRBACMu.Unlock()
	key := req.Namespace + "/" + req.Name
	if _, exists := demoRoleBindings[key]; exists {
		return RBACBindingSummary{}, fmt.Errorf("rolebinding %s/%s already exists", req.Namespace, req.Name)
	}
	demoRoleBindings[key] = binding
	return binding, nil
}

func (d *DemoProvider) DeleteRoleBinding(ctx context.Context, ns, name string) error {
	demoRBACMu.Lock()
	defer demoRBACMu.Unlock()
	key := ns + "/" + name
	if _, ok := demoRoleBindings[key]; !ok {
		return fmt.Errorf("rolebinding %s/%s not found", ns, name)
	}
	delete(demoRoleBindings, key)
	return nil
}

func (d *DemoProvider) EstimateCost(ctx context.Context) (CostEstimate, error) {
	cpuRate, memRate, gpuRate := 20.0, 5.0, costGPURatePerGpu()
	gpuUSD := 2 * gpuRate // demo: 2 GPUs in data/train
	gpuPtr := round1(gpuUSD)
	nsCosts := []NamespaceCost{
		{Namespace: "payments", CPUCores: 6.0, MemoryGi: 12.0, MonthlyUSD: 6*cpuRate + 12*memRate},
		{Namespace: "commerce", CPUCores: 3.0, MemoryGi: 6.0, MonthlyUSD: 3*cpuRate + 6*memRate},
		{Namespace: "data", CPUCores: 4.5, MemoryGi: 16.0, MonthlyUSD: 4.5*cpuRate + 16*memRate + gpuUSD, CostBreakdown: CostBreakdown{GPUUSD: &gpuPtr}},
		{Namespace: "observability", CPUCores: 2.0, MemoryGi: 8.0, MonthlyUSD: 2*cpuRate + 8*memRate},
	}
	var total float64
	for _, n := range nsCosts {
		total += n.MonthlyUSD
	}
	workloadCosts := []WorkloadCost{
		{Namespace: "payments", Workload: "payments-api", Kind: "Deployment", CPUCores: 6.0, MemoryGi: 12.0, MonthlyUSD: 6*cpuRate + 12*memRate},
		{Namespace: "commerce", Workload: "checkout", Kind: "Deployment", CPUCores: 3.0, MemoryGi: 6.0, MonthlyUSD: 3*cpuRate + 6*memRate},
		{Namespace: "data", Workload: "redis", Kind: "StatefulSet", CPUCores: 4.5, MemoryGi: 16.0, MonthlyUSD: 4.5*cpuRate + 16*memRate},
		{Namespace: "data", Workload: "train", Kind: "Job", CPUCores: 0, MemoryGi: 0, MonthlyUSD: gpuUSD, CostBreakdown: CostBreakdown{GPUUSD: &gpuPtr}},
		{Namespace: "observability", Workload: "otel-collector", Kind: "Deployment", CPUCores: 2.0, MemoryGi: 8.0, MonthlyUSD: 2*cpuRate + 8*memRate},
	}
	return CostEstimate{
		TotalMonthlyUSD: round1(total), CPURatePerCore: cpuRate, MemoryRatePerGi: memRate, GPURatePerGpu: gpuRate,
		Namespaces: nsCosts, Workloads: workloadCosts,
	}, nil
}

func (d *DemoProvider) ValidateManifest(ctx context.Context, manifest string) (ValidateResult, error) {
	manifest = strings.TrimSpace(manifest)
	if manifest == "" {
		return ValidateResult{Valid: false, Errors: []string{"empty manifest"}}, nil
	}
	kind, apiVersion, name, ns := parseManifestFields(manifest)
	if kind == "" || apiVersion == "" {
		return ValidateResult{Valid: false, Kind: kind, APIVersion: apiVersion, Errors: []string{"kind and apiVersion are required"}}, nil
	}
	if name == "" {
		return ValidateResult{Valid: false, Kind: kind, APIVersion: apiVersion, Errors: []string{"metadata.name is required"}}, nil
	}
	return ValidateResult{
		Valid: true, Kind: kind, APIVersion: apiVersion, Namespace: ns, Name: name,
		Message: "manifest structure looks valid (demo dry-run)",
	}, nil
}

func parseManifestFields(manifest string) (kind, apiVersion, name, ns string) {
	var obj map[string]any
	if err := json.Unmarshal([]byte(manifest), &obj); err == nil {
		kind, _ = obj["kind"].(string)
		apiVersion, _ = obj["apiVersion"].(string)
		if meta, ok := obj["metadata"].(map[string]any); ok {
			name, _ = meta["name"].(string)
			ns, _ = meta["namespace"].(string)
		}
		return kind, apiVersion, name, ns
	}
	// Lightweight YAML field scrape for demo builds (no yaml dependency).
	for _, line := range strings.Split(manifest, "\n") {
		line = strings.TrimSpace(line)
		if strings.HasPrefix(line, "kind:") {
			kind = strings.TrimSpace(strings.TrimPrefix(line, "kind:"))
			kind = strings.Trim(kind, `"'`)
		} else if strings.HasPrefix(line, "apiVersion:") {
			apiVersion = strings.TrimSpace(strings.TrimPrefix(line, "apiVersion:"))
			apiVersion = strings.Trim(apiVersion, `"'`)
		} else if strings.HasPrefix(line, "name:") && name == "" {
			name = strings.TrimSpace(strings.TrimPrefix(line, "name:"))
			name = strings.Trim(name, `"'`)
		} else if strings.HasPrefix(line, "namespace:") && ns == "" {
			ns = strings.TrimSpace(strings.TrimPrefix(line, "namespace:"))
			ns = strings.Trim(ns, `"'`)
		}
	}
	return kind, apiVersion, name, ns
}

func (d *DemoProvider) VMConsole(ctx context.Context, ns, name string) (VMConsoleInfo, error) {
	vms, err := d.ListVirtualMachines(ctx, ns)
	if err != nil {
		return VMConsoleInfo{}, err
	}
	for _, vm := range vms {
		if vm.Name == name {
			return VMConsoleInfo{
				Namespace: ns, Name: name, Ready: vm.Ready,
				VNCPath: fmt.Sprintf("/apis/subresources.kubevirt.io/v1/namespaces/%s/virtualmachineinstances/%s/vnc", ns, name),
				Virtctl: fmt.Sprintf("virtctl vnc %s -n %s", name, ns),
				WsPath:  fmt.Sprintf("/api/v1/vms/%s/%s/vnc", ns, name),
			}, nil
		}
	}
	return VMConsoleInfo{}, fmt.Errorf("vm %s/%s not found", ns, name)
}

var (
	demoConfigMapsMu sync.Mutex
	demoConfigMaps   = map[string]ConfigMapDetail{
		"default/app-config": {
			Namespace: "default", Name: "app-config", Age: "5d",
			Data:   map[string]string{"LOG_LEVEL": "info", "FEATURE_FLAGS": "beta-checkout=true"},
			Labels: map[string]string{"app": "edge"},
		},
		"observability/otel-collector-config": {
			Namespace: "observability", Name: "otel-collector-config", Age: "19d",
			Data: map[string]string{"config.yaml": "receivers:\n  otlp:\n    protocols:\n      grpc:"},
		},
	}
)

func configMapKey(ns, name string) string { return ns + "/" + name }

func (d *DemoProvider) ListConfigMaps(ctx context.Context, ns string) ([]ConfigMapSummary, error) {
	demoConfigMapsMu.Lock()
	defer demoConfigMapsMu.Unlock()
	out := make([]ConfigMapSummary, 0, len(demoConfigMaps))
	for _, c := range demoConfigMaps {
		if ns != "" && ns != "all" && c.Namespace != ns {
			continue
		}
		keys := make([]string, 0, len(c.Data))
		for k := range c.Data {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		out = append(out, ConfigMapSummary{Namespace: c.Namespace, Name: c.Name, Keys: keys, KeyCount: len(keys), Age: c.Age})
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Namespace == out[j].Namespace {
			return out[i].Name < out[j].Name
		}
		return out[i].Namespace < out[j].Namespace
	})
	return out, nil
}

func (d *DemoProvider) GetConfigMap(ctx context.Context, ns, name string) (ConfigMapDetail, error) {
	demoConfigMapsMu.Lock()
	defer demoConfigMapsMu.Unlock()
	c, ok := demoConfigMaps[configMapKey(ns, name)]
	if !ok {
		return ConfigMapDetail{}, fmt.Errorf("configmap %s/%s not found", ns, name)
	}
	return c, nil
}

func (d *DemoProvider) CreateConfigMap(ctx context.Context, req CreateConfigMapRequest) (ConfigMapDetail, error) {
	if req.Namespace == "" || req.Name == "" {
		return ConfigMapDetail{}, fmt.Errorf("namespace and name are required")
	}
	if len(req.Data) == 0 {
		return ConfigMapDetail{}, fmt.Errorf("at least one data entry is required")
	}
	detail := ConfigMapDetail{Namespace: req.Namespace, Name: req.Name, Data: req.Data, Labels: req.Labels, Age: "now"}
	demoConfigMapsMu.Lock()
	defer demoConfigMapsMu.Unlock()
	key := configMapKey(req.Namespace, req.Name)
	if _, exists := demoConfigMaps[key]; exists {
		return ConfigMapDetail{}, fmt.Errorf("configmap %s/%s already exists", req.Namespace, req.Name)
	}
	demoConfigMaps[key] = detail
	return detail, nil
}

func (d *DemoProvider) DeleteConfigMap(ctx context.Context, ns, name string) error {
	demoConfigMapsMu.Lock()
	defer demoConfigMapsMu.Unlock()
	key := configMapKey(ns, name)
	if _, ok := demoConfigMaps[key]; !ok {
		return fmt.Errorf("configmap %s/%s not found", ns, name)
	}
	delete(demoConfigMaps, key)
	return nil
}

func (d *DemoProvider) ListResourceQuotas(ctx context.Context, ns string) ([]ResourceQuotaSummary, error) {
	all := []ResourceQuotaSummary{
		{Namespace: "tenant-a", Name: "tenant-a-quota", Age: "30d",
			Hard: map[string]string{"requests.cpu": "20", "requests.memory": "40Gi", "pods": "100"},
			Used: map[string]string{"requests.cpu": "6", "requests.memory": "12Gi", "pods": "23"}},
		{Namespace: "tenant-b", Name: "tenant-b-quota", Age: "30d",
			Hard: map[string]string{"requests.cpu": "10", "requests.memory": "20Gi", "pods": "50"},
			Used: map[string]string{"requests.cpu": "3", "requests.memory": "6Gi", "pods": "11"}},
	}
	out := make([]ResourceQuotaSummary, 0, len(all))
	for _, q := range all {
		if ns == "" || ns == "all" || q.Namespace == ns {
			out = append(out, q)
		}
	}
	demoQuotaExtraMu.Lock()
	for _, q := range demoQuotaExtra {
		if ns == "" || ns == "all" || q.Namespace == ns {
			out = append(out, q)
		}
	}
	demoQuotaExtraMu.Unlock()
	return out, nil
}

func (d *DemoProvider) ListLimitRanges(ctx context.Context, ns string) ([]LimitRangeSummary, error) {
	all := []LimitRangeSummary{
		{Namespace: "tenant-a", Name: "tenant-a-limits", Age: "30d", Limits: []LimitRangeItem{
			{Type: "Container", Default: "cpu=500m mem=512Mi", DefaultRequest: "cpu=100m mem=128Mi", Max: "cpu=2 mem=2Gi"},
		}},
	}
	out := make([]LimitRangeSummary, 0, len(all))
	for _, l := range all {
		if ns == "" || ns == "all" || l.Namespace == ns {
			out = append(out, l)
		}
	}
	return out, nil
}

func (d *DemoProvider) ListIngresses(ctx context.Context, ns string) ([]IngressSummary, error) {
	all := []IngressSummary{
		{Namespace: "commerce", Name: "checkout", Class: "nginx", Hosts: []string{"checkout.zyvor.dev"}, Address: "203.0.113.10", TLS: true, Age: "20d"},
		{Namespace: "payments", Name: "payments-api", Class: "nginx", Hosts: []string{"api.payments.zyvor.dev"}, Address: "203.0.113.11", TLS: true, Age: "9d"},
	}
	out := make([]IngressSummary, 0, len(all))
	for _, i := range all {
		if ns == "" || ns == "all" || i.Namespace == ns {
			out = append(out, i)
		}
	}
	demoIngressExtraMu.Lock()
	for _, i := range demoIngressExtra {
		if ns == "" || ns == "all" || i.Namespace == ns {
			out = append(out, i)
		}
	}
	demoIngressExtraMu.Unlock()
	return out, nil
}

func (d *DemoProvider) ListGateways(ctx context.Context, ns string) ([]GatewaySummary, error) {
	all := []GatewaySummary{
		{Kind: "GatewayClass", Name: "setura", Controller: "zyvor.dev/setura-gateway", Provider: "setura", Status: "Accepted", Age: "60d"},
		{Kind: "Gateway", Namespace: "commerce", Name: "checkout-gateway", Class: "setura", Provider: "setura", Hosts: []string{"checkout.zyvor.dev"}, Addresses: []string{"203.0.113.40"}, Status: "Programmed", Age: "20d"},
		{Kind: "HTTPRoute", Namespace: "commerce", Name: "checkout-route", Hosts: []string{"checkout.zyvor.dev"}, Status: "Accepted", Age: "20d"},
		{Kind: "HTTPRoute", Namespace: "commerce", Name: "checkout-grpc", Hosts: []string{"checkout-grpc.zyvor.dev"}, Status: "Accepted", Age: "12d"},
	}
	out := make([]GatewaySummary, 0, len(all))
	for _, g := range all {
		if ns == "" || ns == "all" || g.Namespace == "" || g.Namespace == ns {
			out = append(out, g)
		}
	}
	return out, nil
}

var (
	demoJobsMu     sync.Mutex
	demoJobCounter int
	demoJobs       = map[string]JobSummary{
		"default/nightly-etl-29123456": {Namespace: "default", Name: "nightly-etl-29123456", OwnerCronJob: "nightly-etl", Status: "Complete", Completions: "1/1", Duration: "42s", Age: "13h"},
		"default/nightly-etl-29123457": {Namespace: "default", Name: "nightly-etl-29123457", OwnerCronJob: "nightly-etl", Status: "Complete", Completions: "1/1", Duration: "39s", Age: "37h"},
		"commerce/report-export-8821":  {Namespace: "commerce", Name: "report-export-8821", OwnerCronJob: "report-export", Status: "Failed", Completions: "0/1", Duration: "12s", Age: "2d"},
	}
	demoCronJobs = map[string]CronJobSummary{
		"default/nightly-etl":    {Namespace: "default", Name: "nightly-etl", Schedule: "0 2 * * *", Suspend: false, Active: 0, LastSchedule: "13h ago", Age: "60d"},
		"commerce/report-export": {Namespace: "commerce", Name: "report-export", Schedule: "0 */6 * * *", Suspend: false, Active: 0, LastSchedule: "2d ago", Age: "45d"},
	}
)

func (d *DemoProvider) ListJobs(ctx context.Context, ns string) ([]JobSummary, error) {
	demoJobsMu.Lock()
	defer demoJobsMu.Unlock()
	out := make([]JobSummary, 0, len(demoJobs))
	for _, j := range demoJobs {
		if ns != "" && ns != "all" && j.Namespace != ns {
			continue
		}
		out = append(out, j)
	}
	sort.Slice(out, func(i, k int) bool {
		if out[i].Namespace == out[k].Namespace {
			return out[i].Name < out[k].Name
		}
		return out[i].Namespace < out[k].Namespace
	})
	return out, nil
}

func (d *DemoProvider) DeleteJob(ctx context.Context, ns, name string) error {
	demoJobsMu.Lock()
	defer demoJobsMu.Unlock()
	key := ns + "/" + name
	if _, ok := demoJobs[key]; !ok {
		return fmt.Errorf("job %s/%s not found", ns, name)
	}
	delete(demoJobs, key)
	return nil
}

func (d *DemoProvider) ListCronJobs(ctx context.Context, ns string) ([]CronJobSummary, error) {
	demoJobsMu.Lock()
	defer demoJobsMu.Unlock()
	out := make([]CronJobSummary, 0, len(demoCronJobs))
	for _, c := range demoCronJobs {
		if ns != "" && ns != "all" && c.Namespace != ns {
			continue
		}
		out = append(out, c)
	}
	sort.Slice(out, func(i, k int) bool {
		if out[i].Namespace == out[k].Namespace {
			return out[i].Name < out[k].Name
		}
		return out[i].Namespace < out[k].Namespace
	})
	return out, nil
}

func (d *DemoProvider) TriggerCronJob(ctx context.Context, ns, name string) (JobSummary, error) {
	demoJobsMu.Lock()
	defer demoJobsMu.Unlock()
	cj, ok := demoCronJobs[ns+"/"+name]
	if !ok {
		return JobSummary{}, fmt.Errorf("cronjob %s/%s not found", ns, name)
	}
	demoJobCounter++
	job := JobSummary{
		Namespace:    ns,
		Name:         fmt.Sprintf("%s-manual-%d", name, demoJobCounter),
		OwnerCronJob: name,
		Status:       "Running",
		Completions:  "0/1",
		Age:          "now",
	}
	demoJobs[job.Namespace+"/"+job.Name] = job
	cj.LastSchedule = "now"
	demoCronJobs[ns+"/"+name] = cj
	return job, nil
}

func (d *DemoProvider) SetCronJobSuspend(ctx context.Context, ns, name string, suspend bool) error {
	demoJobsMu.Lock()
	defer demoJobsMu.Unlock()
	key := ns + "/" + name
	cj, ok := demoCronJobs[key]
	if !ok {
		return fmt.Errorf("cronjob %s/%s not found", ns, name)
	}
	cj.Suspend = suspend
	demoCronJobs[key] = cj
	return nil
}

func (d *DemoProvider) DeleteCronJob(ctx context.Context, ns, name string) error {
	demoJobsMu.Lock()
	defer demoJobsMu.Unlock()
	key := ns + "/" + name
	if _, ok := demoCronJobs[key]; !ok {
		return fmt.Errorf("cronjob %s/%s not found", ns, name)
	}
	delete(demoCronJobs, key)
	return nil
}

var (
	demoHPAsMu sync.Mutex
	demoHPAs   = map[string]HPASummary{
		"default/payments-api": {Namespace: "default", Name: "payments-api", TargetKind: "Deployment", TargetName: "payments-api", MinReplicas: 3, MaxReplicas: 12, CurrentReplicas: 6, TargetCPUPercent: 70, CurrentCPUPercent: 54, Age: "20d",
			DesiredReplicas: 6, LastScaleTime: "2026-08-26T21:40:00Z",
			Metrics: []HPAMetric{{Type: "Resource", Name: "cpu", TargetType: "Utilization", Target: "70%", Current: "54%"}},
			Conditions: []AutoscalerCondition{
				{Type: "AbleToScale", Status: "False", Reason: "FailedGetScale", Message: `the HPA controller was unable to get the target's current scale: deployments/scale.apps "payments-api" not found`},
			}},
		"commerce/checkout": {Namespace: "commerce", Name: "checkout", TargetKind: "Deployment", TargetName: "checkout", MinReplicas: 2, MaxReplicas: 8, CurrentReplicas: 3, TargetCPUPercent: 75, CurrentCPUPercent: 41, Age: "11d",
			DesiredReplicas: 4, LastScaleTime: "2026-08-27T01:52:10Z", Behavior: true,
			Metrics: []HPAMetric{
				{Type: "Resource", Name: "cpu", TargetType: "Utilization", Target: "75%", Current: "41%"},
				{Type: "Resource", Name: "memory", TargetType: "Utilization", Target: "80%", Current: "86%"},
			},
			Conditions: []AutoscalerCondition{
				{Type: "AbleToScale", Status: "True", Reason: "ScaleDownStabilized", Message: "recent recommendations were higher than current one, applying the highest recent recommendation"},
				{Type: "ScalingActive", Status: "True", Reason: "ValidMetricFound", Message: "the HPA was able to successfully calculate a replica count from memory resource utilization (percentage of request)"},
				{Type: "ScalingLimited", Status: "False", Reason: "DesiredWithinRange", Message: "the desired count is within the acceptable range"},
			}},
		"observability/otel-collector": {Namespace: "observability", Name: "otel-collector", TargetKind: "Deployment", TargetName: "otel-collector", MinReplicas: 2, MaxReplicas: 10, CurrentReplicas: 4, Age: "19d",
			DesiredReplicas: 4, LastScaleTime: "2026-08-26T18:05:44Z",
			Metrics: []HPAMetric{
				{Type: "External", Name: "kafka_consumergroup_lag", TargetType: "AverageValue", Target: "500", Current: "312"},
				{Type: "Pods", Name: "otelcol_exporter_queue_size", TargetType: "AverageValue", Target: "1k", Current: ""},
			},
			Conditions: []AutoscalerCondition{
				{Type: "AbleToScale", Status: "True", Reason: "ReadyForNewScale", Message: "recommended size matches current size"},
				{Type: "ScalingActive", Status: "True", Reason: "ValidMetricFound", Message: "the HPA was able to successfully calculate a replica count from external metric kafka_consumergroup_lag"},
				{Type: "ScalingLimited", Status: "False", Reason: "DesiredWithinRange", Message: "the desired count is within the acceptable range"},
			}},
	}
)

func (d *DemoProvider) ListHPAs(ctx context.Context, ns string) ([]HPASummary, error) {
	demoHPAsMu.Lock()
	defer demoHPAsMu.Unlock()
	out := make([]HPASummary, 0, len(demoHPAs))
	for _, h := range demoHPAs {
		if ns != "" && ns != "all" && h.Namespace != ns {
			continue
		}
		out = append(out, h)
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Namespace == out[j].Namespace {
			return out[i].Name < out[j].Name
		}
		return out[i].Namespace < out[j].Namespace
	})
	return out, nil
}

func (d *DemoProvider) CreateHPA(ctx context.Context, req CreateHPARequest) (HPASummary, error) {
	req, err := normalizeCreateHPARequest(req)
	if err != nil {
		return HPASummary{}, err
	}
	h := HPASummary{
		Namespace: req.Namespace, Name: req.Name,
		TargetKind: req.TargetKind, TargetName: req.TargetName,
		MinReplicas: req.MinReplicas, MaxReplicas: req.MaxReplicas, CurrentReplicas: req.MinReplicas,
		TargetCPUPercent: req.TargetCPUPercent, CurrentCPUPercent: 0, Age: "now",
		Metrics: hpaRequestMetrics(req), Conditions: []AutoscalerCondition{},
		Behavior: req.ScaleDownStabilizationSeconds > 0,
	}
	demoHPAsMu.Lock()
	defer demoHPAsMu.Unlock()
	key := req.Namespace + "/" + req.Name
	if _, exists := demoHPAs[key]; exists {
		return HPASummary{}, fmt.Errorf("hpa %s/%s already exists", req.Namespace, req.Name)
	}
	demoHPAs[key] = h
	return h, nil
}

func (d *DemoProvider) DeleteHPA(ctx context.Context, ns, name string) error {
	demoHPAsMu.Lock()
	defer demoHPAsMu.Unlock()
	key := ns + "/" + name
	if _, ok := demoHPAs[key]; !ok {
		return fmt.Errorf("hpa %s/%s not found", ns, name)
	}
	delete(demoHPAs, key)
	return nil
}

func (d *DemoProvider) ListPodDisruptionBudgets(ctx context.Context, ns string) ([]PDBSummary, error) {
	all := []PDBSummary{
		{Namespace: "commerce", Name: "checkout-pdb", MinAvailable: "1", CurrentHealthy: 3, DesiredHealthy: 1, ExpectedPods: 3, Age: "18d"},
		{Namespace: "payments", Name: "payments-api-pdb", MaxUnavailable: "1", CurrentHealthy: 6, DesiredHealthy: 5, ExpectedPods: 6, Age: "30d"},
	}
	out := make([]PDBSummary, 0, len(all))
	for _, p := range all {
		if ns == "" || ns == "all" || p.Namespace == ns {
			out = append(out, p)
		}
	}
	return out, nil
}

var (
	demoNetPolMu sync.Mutex
	demoNetPols  = map[string]NetworkPolicySummary{
		"payments/deny-all-ingress": {Namespace: "payments", Name: "deny-all-ingress", PodSelector: "(all pods)", PolicyTypes: []string{"Ingress"}, Age: "40d"},
		"commerce/allow-checkout":   {Namespace: "commerce", Name: "allow-checkout", PodSelector: "app=checkout", PolicyTypes: []string{"Ingress", "Egress"}, Age: "18d"},
	}
)

func (d *DemoProvider) ListNetworkPolicies(ctx context.Context, ns string) ([]NetworkPolicySummary, error) {
	demoNetPolMu.Lock()
	defer demoNetPolMu.Unlock()
	out := make([]NetworkPolicySummary, 0, len(demoNetPols))
	for _, p := range demoNetPols {
		if ns != "" && ns != "all" && p.Namespace != ns {
			continue
		}
		out = append(out, p)
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Namespace == out[j].Namespace {
			return out[i].Name < out[j].Name
		}
		return out[i].Namespace < out[j].Namespace
	})
	return out, nil
}

func (d *DemoProvider) DeleteNetworkPolicy(ctx context.Context, ns, name string) error {
	demoNetPolMu.Lock()
	defer demoNetPolMu.Unlock()
	key := ns + "/" + name
	if _, ok := demoNetPols[key]; !ok {
		return fmt.Errorf("networkpolicy %s/%s not found", ns, name)
	}
	delete(demoNetPols, key)
	return nil
}

func (d *DemoProvider) ApplyManifest(ctx context.Context, manifest string) (ApplyResult, error) {
	return ApplyResult{Valid: false, Message: "apply is not available in demo mode — requires a real cluster (build with -tags kubernetes)"}, nil
}

func (d *DemoProvider) GetPodMetrics(ctx context.Context, ns, name string) (PodMetricSeries, error) {
	points := make([]PodMetricPoint, 0, 8)
	now := time.Now().UTC()
	for i := 7; i >= 0; i-- {
		points = append(points, PodMetricPoint{
			At:     now.Add(-time.Duration(i) * time.Minute).Format("15:04:05"),
			CPU:    120 + int64(i*7%40),
			Memory: 180_000_000 + int64(i*3_500_000%60_000_000),
		})
	}
	return PodMetricSeries{
		Namespace: ns, Name: name, CPUMillicores: 150, MemoryBytes: 210_000_000,
		Containers: []ContainerMetric{{Name: "app", CPUMillicores: 150, MemoryBytes: 210_000_000}},
		Points:     points, Source: "demo",
	}, nil
}

func (d *DemoProvider) GetNodeMetrics(ctx context.Context, name string) (NodeMetricSeries, error) {
	return NodeMetricSeries{Name: name, CPUMillicores: 3200, MemoryBytes: 24_000_000_000, Points: demoNodeSeries(name, time.Now().UTC()), Source: "demo"}, nil
}

// demoNodeSeries is a deterministic 24-point (two-minute step) CPU / memory history for a node.
// The shape depends only on the node name, and the newest point equals the headline values
// (3200 m, 24 GB) so the sparkline ends where the number says it does.
func demoNodeSeries(name string, now time.Time) []NodeMetricPoint {
	var seed int64
	for _, c := range name {
		seed = seed*31 + int64(c)
	}
	phase := float64(seed%628) / 100
	const n = 24
	wave := func(k int) float64 {
		x := float64(k)
		return math.Sin(phase+x/3.2) + 0.5*math.Sin(phase*2+x/1.3)
	}
	last := wave(n - 1)
	points := make([]NodeMetricPoint, 0, n)
	for k := 0; k < n; k++ {
		d := wave(k) - last
		points = append(points, NodeMetricPoint{
			At:     now.Add(-time.Duration(n-1-k) * 2 * time.Minute).Format("15:04:05"),
			CPU:    3200 + int64(math.Round(d*420)),
			Memory: 24_000_000_000 + int64(math.Round(d*1_300_000_000)),
		})
	}
	return points
}

func (d *DemoProvider) ListCRDs(ctx context.Context) ([]CRDSummary, error) {
	return []CRDSummary{
		{Group: "monitoring.coreos.com", Version: "v1", Kind: "PrometheusRule", Plural: "prometheusrules", Scope: "Namespaced", Age: "60d"},
		{Group: "snapshot.storage.k8s.io", Version: "v1", Kind: "VolumeSnapshot", Plural: "volumesnapshots", Scope: "Namespaced", Age: "60d"},
		{Group: "argoproj.io", Version: "v1alpha1", Kind: "Application", Plural: "applications", Scope: "Namespaced", Age: "60d"},
		{Group: "kubevirt.io", Version: "v1", Kind: "VirtualMachine", Plural: "virtualmachines", Scope: "Namespaced", Age: "60d"},
	}, nil
}

var (
	demoCRDInstancesMu sync.Mutex
	demoCRDDeleted     = map[string]bool{}
)

func crdInstanceKey(group, plural, ns, name string) string {
	return group + "/" + plural + "/" + ns + "/" + name
}

func (d *DemoProvider) ListCRDInstances(ctx context.Context, group, version, plural, ns string) ([]map[string]any, error) {
	all := []map[string]any{
		{"name": "demo-instance-1", "namespace": "default", "age": "5d"},
		{"name": "demo-instance-2", "namespace": "default", "age": "12d"},
	}
	demoCRDInstancesMu.Lock()
	defer demoCRDInstancesMu.Unlock()
	out := make([]map[string]any, 0, len(all))
	for _, inst := range all {
		if demoCRDDeleted[crdInstanceKey(group, plural, inst["namespace"].(string), inst["name"].(string))] {
			continue
		}
		out = append(out, inst)
	}
	return filterNS(ns, out, func(m map[string]any) string { return m["namespace"].(string) }), nil
}

func (d *DemoProvider) GetCRDInstance(ctx context.Context, group, version, plural, ns, name string) (map[string]any, error) {
	demoCRDInstancesMu.Lock()
	deleted := demoCRDDeleted[crdInstanceKey(group, plural, ns, name)]
	demoCRDInstancesMu.Unlock()
	if deleted {
		return nil, fmt.Errorf("%s %s/%s not found", plural, ns, name)
	}
	return map[string]any{
		"apiVersion": group + "/" + version,
		"kind":       plural,
		"metadata":   map[string]any{"name": name, "namespace": ns},
		"spec":       map[string]any{"note": "demo mode — synthetic instance"},
	}, nil
}

func (d *DemoProvider) DeleteCRDInstance(ctx context.Context, group, version, plural, ns, name string) error {
	demoCRDInstancesMu.Lock()
	defer demoCRDInstancesMu.Unlock()
	k := crdInstanceKey(group, plural, ns, name)
	if demoCRDDeleted[k] {
		return fmt.Errorf("%s %s/%s not found", plural, ns, name)
	}
	demoCRDDeleted[k] = true
	return nil
}

func (d *DemoProvider) ListPlugins(ctx context.Context) ([]PluginManifest, error) {
	return []PluginManifest{
		{
			Name:        "volume-snapshots-viewer",
			DisplayName: "Volume Snapshots",
			Icon:        "Snowflake",
			Target:      PluginTarget{Group: "snapshot.storage.k8s.io", Version: "v1", Kind: "VolumeSnapshot", Plural: "volumesnapshots", Scope: "Namespaced"},
			Columns: []PluginColumn{
				{Path: "name", Label: "Name", Type: "name"},
				{Path: "namespace", Label: "Namespace", Type: "string"},
				{Path: "age", Label: "Age", Type: "age"},
			},
			Actions: []PluginAction{{Name: "delete", Type: "delete"}},
		},
	}, nil
}

func (d *DemoProvider) ListAdmissionWebhooks(ctx context.Context) ([]AdmissionWebhookSummary, error) {
	return []AdmissionWebhookSummary{
		{ConfigName: "cert-manager-webhook", WebhookName: "webhook.cert-manager.io", Type: "Validating", Rules: []string{"cert-manager.io/v1/certificaterequests"}, FailurePolicy: "Fail", Age: "60d"},
		{ConfigName: "kubevirt-node-labeller", WebhookName: "virt-launcher.kubevirt.io", Type: "Mutating", Rules: []string{"kubevirt.io/v1/virtualmachineinstances"}, FailurePolicy: "Ignore", Age: "60d"},
	}, nil
}
