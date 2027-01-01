package api

import (
	"context"
	"encoding/json"
	"regexp"
	"strings"
	"testing"

	"github.com/zyvorai/axiom/internal/platform"
)

// The restricted accounts in these tests (scoped, scopedop) may only see
// "payments". The demo data has objects in many other namespaces.

var scopeNamespaceRe = regexp.MustCompile(`"namespace": ?"([^"]+)"`)

func assertOnlyPayments(t *testing.T, what, body string) {
	t.Helper()
	for _, m := range scopeNamespaceRe.FindAllStringSubmatch(body, -1) {
		if m[1] != "payments" {
			t.Errorf("%s leaks namespace %q", what, m[1])
			return
		}
	}
}

// Reads that must be refused to a restricted account unless it names one of its
// namespaces, and must then carry that namespace's objects only.
var scopedReadPaths = []string{
	"/api/v1/certificates",
	"/api/v1/security/vulnerabilities",
	"/api/v1/gateway-api",
	"/api/v1/rollouts",
	"/api/v1/cost",
	"/api/v1/persistentvolumes",
	"/api/v1/alertmanager/alerts",
	"/api/v1/alertmanager/silences",
	"/api/v1/haven/admin",
}

func TestClusterReadsRequireAnAllowedNamespace(t *testing.T) {
	e := newAccelEnv(t)
	for _, path := range scopedReadPaths {
		for _, who := range []string{"scoped", "scopedop"} {
			for _, q := range []string{"", "?namespace=", "?namespace=all", "?namespace=ml", "?namespace=payments&namespace=ml"} {
				if w := e.do("GET", path+q, "", asCost(who)); w.Code != 403 {
					t.Errorf("%s GET %s%s: %d want 403", who, path, q, w.Code)
				}
			}
			w := e.do("GET", path+"?namespace=payments", "", asCost(who))
			if w.Code != 200 {
				t.Errorf("%s GET %s own namespace: %d %s", who, path, w.Code, w.Body.String())
			}
			assertOnlyPayments(t, who+" "+path, w.Body.String())
		}
		for _, q := range []string{"", "?namespace=all"} {
			if w := e.do("GET", path+q, "", asCost("viewer")); w.Code != 200 {
				t.Errorf("viewer GET %s%s: %d %s", path, q, w.Code, w.Body.String())
			}
		}
	}
}

func TestNamespacedReadsCarryOnlyThatNamespace(t *testing.T) {
	e := newAccelEnv(t)
	paths := append([]string{
		"/api/v1/events", "/api/v1/alerts", "/api/v1/external-secrets/health",
		"/api/v1/haven/identity", "/api/v1/crds/cert-manager.io/v1/certificates",
		"/api/v1/changes", "/api/v1/timeline", "/api/v1/security/reports",
		"/api/v1/workloads", "/api/v1/pods", "/api/v1/services", "/api/v1/namespaces",
	}, scopedReadPaths...)
	for _, path := range paths {
		w := e.do("GET", path+"?namespace=payments", "", asCost("scopedop"))
		if w.Code != 200 {
			t.Errorf("GET %s: %d %s", path, w.Code, w.Body.String())
		}
		assertOnlyPayments(t, path, w.Body.String())
	}
}

func TestScopedReadContents(t *testing.T) {
	e := newAccelEnv(t)
	get := func(path, who string) string { return e.do("GET", path, "", asCost(who)).Body.String() }

	var all, own platform.CostEstimate
	if err := json.Unmarshal([]byte(get("/api/v1/cost", "viewer")), &all); err != nil {
		t.Fatal(err)
	}
	if err := json.Unmarshal([]byte(get("/api/v1/cost?namespace=payments", "scoped")), &own); err != nil {
		t.Fatal(err)
	}
	if len(own.Namespaces) != 1 || own.TotalMonthlyUSD != own.Namespaces[0].MonthlyUSD || own.TotalMonthlyUSD >= all.TotalMonthlyUSD || own.IdleMonthlyUSD != 0 {
		t.Errorf("cost not scoped: %+v", own)
	}
	if b := get("/api/v1/persistentvolumes?namespace=payments", "scoped"); strings.Contains(b, "data/") || strings.Contains(b, "default/") {
		t.Errorf("foreign claims: %s", b)
	}
	if b := get("/api/v1/persistentvolumes?namespace=data", "viewer"); !strings.Contains(b, "data/postgres-data") || strings.Contains(b, "default/") {
		t.Errorf("data claims: %s", b)
	}
	if b := get("/api/v1/certificates?namespace=ml", "viewer"); !strings.Contains(b, `"internal-ca-cert"`) || !strings.Contains(b, "ClusterIssuer") || strings.Contains(b, "api-tls") {
		t.Errorf("ml certificates: %s", b)
	}
	// Only the caller's namespaces are listed; others still see all of them.
	if b := get("/api/v1/namespaces", "scoped"); !strings.Contains(b, `"payments"`) || strings.Contains(b, `"observability"`) {
		t.Errorf("scoped namespaces: %s", b)
	}
	if b := get("/api/v1/namespaces", "viewer"); !strings.Contains(b, `"observability"`) {
		t.Errorf("viewer namespaces: %s", b)
	}
	if w := e.do("GET", "/api/v1/upgrade-risk", "", asCost("scoped")); w.Code != 403 {
		t.Errorf("upgrade-risk: %d want 403", w.Code)
	}
}

// Audit entries that belong to no single namespace name other accounts and
// other namespaces' workloads.
func TestChangesHidesClusterAuditFromRestricted(t *testing.T) {
	e := newAccelEnv(t)
	platform.RecordAxiomAudit("cost.rightsizing_apply", "Deployment/ml/secret-model/app", "", "someone-else")
	if b := e.do("GET", "/api/v1/changes?namespace=payments", "", asCost("scoped")).Body.String(); strings.Contains(b, "secret-model") || strings.Contains(b, "someone-else") {
		t.Errorf("leaks cluster audit: %s", b)
	}
	if b := e.do("GET", "/api/v1/changes", "", asCost("viewer")).Body.String(); !strings.Contains(b, "secret-model") {
		t.Errorf("viewer lost the entry: %s", b)
	}
}

func TestMetricsPathsCannotReachOtherNamespaces(t *testing.T) {
	e := newAccelEnv(t)
	for _, q := range []string{"", "?namespace=ml", "?namespace=all", "?namespace=ml&kind=workload"} {
		if w := e.do("GET", "/api/v1/metrics/history"+q, "", asCost("scoped")); w.Code != 403 {
			t.Errorf("history%s: %d want 403", q, w.Code)
		}
	}
	for _, q := range []string{"?namespace=payments&name=api", "?kind=node&name=worker-1"} {
		if w := e.do("GET", "/api/v1/metrics/history"+q, "", asCost("scoped")); w.Code != 200 {
			t.Errorf("history%s: %d %s", q, w.Code, w.Body.String())
		}
	}
	// A name is spliced into a PromQL selector, so it must be a plain name.
	inject := `?namespace=payments&name=x%22%7D)+or+up%7Ba%3D%22`
	for _, q := range []string{inject, inject + "&kind=node"} {
		if w := e.do("GET", "/api/v1/metrics/history"+q, "", asCost("scoped")); w.Code != 400 {
			t.Errorf("history%s: %d want 400", q, w.Code)
		}
	}
	// An escaped slash must not turn one allowed segment into another object.
	for _, p := range []string{
		"/api/v1/pods/payments/..%2F..%2Fml%2Fpods%2Fx/metrics",
		"/api/v1/nodes/..%2Fnamespaces%2Fml%2Fpods/metrics",
		"/api/v1/crds/example.com/v1/..%2F..%2Fml%2Fsecrets?namespace=payments",
		"/api/v1/crds/example.com/v1/..%2F..%2Fml%2Fsecrets/x?namespace=payments",
		"/api/v1/crds/%2E%2E/api%2Fv1/secrets?namespace=payments",
	} {
		if w := e.do("GET", p, "", asCost("scoped")); w.Code != 400 {
			t.Errorf("%s: %d want 400", p, w.Code)
		}
	}
}

// The guard authorizes ?namespace=, but these routes act on the body.
func TestWritesCannotNameAnotherNamespaceInTheBody(t *testing.T) {
	e := newAccelEnv(t)
	routes := []string{
		"/api/v1/workloads", "/api/v1/services", "/api/v1/secrets", "/api/v1/configmaps",
		"/api/v1/resourcequotas", "/api/v1/ingresses", "/api/v1/volumes", "/api/v1/vms",
		"/api/v1/vm-snapshots", "/api/v1/vm-clones", "/api/v1/vm-exports", "/api/v1/vm-restores",
		"/api/v1/backups", "/api/v1/backups/restore", "/api/v1/velero/backups",
		"/api/v1/velero/schedules", "/api/v1/agent-runs", "/api/v1/hpas",
	}
	for _, path := range routes {
		bodies := []string{`{"namespace":"ml","name":"x"}`, `{"name":"x"}`}
		if path == "/api/v1/backups/restore" { // its body has no "name"
			bodies = []string{`{"namespace":"ml"}`, `{}`}
		}
		for _, body := range bodies {
			if w := e.do("POST", path+"?namespace=payments", body, asCost("scopedop")); w.Code != 403 {
				t.Errorf("POST %s %s: %d want 403 (%s)", path, body, w.Code, w.Body.String())
			}
		}
		if w := e.do("POST", path+"?namespace=payments", bodies[0], asCost("oper")); w.Code == 403 {
			t.Errorf("unrestricted operator refused on %s", path)
		}
	}
	own := `{"namespace":"payments","name":"x","data":{"a":"b"}}`
	if w := e.do("POST", "/api/v1/configmaps?namespace=payments", own, asCost("scopedop")); w.Code != 201 {
		t.Errorf("own namespace: %d %s", w.Code, w.Body.String())
	}
	for _, c := range []struct{ path, body string }{
		// A target, or a list of namespaces, is a second way to name one.
		{"/api/v1/agent-runs", `{"namespace":"payments","goal":"g","target":{"kind":"Pod","namespace":"ml","name":"p"}}`},
		{"/api/v1/velero/backups", `{"namespace":"payments","name":"b"}`},
		{"/api/v1/velero/backups", `{"namespace":"payments","name":"b","includedNamespaces":["ml"]}`},
		{"/api/v1/velero/backups", `{"namespace":"payments","name":"b","includedNamespaces":["*"]}`},
		// A schedule always backs up every namespace.
		{"/api/v1/velero/schedules", `{"namespace":"payments","name":"s","schedule":"0 1 * * *"}`},
		// A restore may write cluster-scoped objects and any namespace in the backup.
		{"/api/v1/velero/restores", `{"namespace":"payments","name":"r","backupName":"b"}`},
		{"/api/v1/velero/restores/preview", `{"namespace":"payments","name":"r","backupName":"b"}`},
	} {
		if w := e.do("POST", c.path+"?namespace=payments", c.body, asCost("scopedop")); w.Code != 403 {
			t.Errorf("POST %s %s: %d want 403", c.path, c.body, w.Code)
		}
	}
}

// Approving a run executes its plan, whose actions name their own targets.
func TestAgentRunPlanCannotReachOtherNamespaces(t *testing.T) {
	e := newAccelEnv(t)
	p := platform.NewDemoProvider()
	ctx := context.Background()
	dry := true
	for name, action := range map[string]platform.AgentAction{
		"target": {Type: platform.AgentActionRestartPod, Target: &platform.AgentObjectRef{Kind: "Pod", Namespace: "ml", Name: "p"}},
		"param":  {Type: platform.AgentActionApplyRightsizing, Params: map[string]string{"namespace": "ml"}},
		"node":   {Type: platform.AgentActionCordonNode, Target: &platform.AgentObjectRef{Kind: "Node", Name: "worker-1"}},
	} {
		run, err := p.CreateAgentRun(ctx, platform.CreateAgentRunRequest{Namespace: "payments", Name: "scope-" + name, Goal: "g", DryRun: &dry})
		if err != nil {
			t.Fatal(err)
		}
		run.Plan = &platform.AgentPlan{Actions: []platform.AgentAction{action}}
		run.Phase, run.Approval = "Proposed", "Pending"
		if _, err := p.UpdateAgentRun(ctx, run); err != nil {
			t.Fatal(err)
		}
		url := "/api/v1/agent-runs/payments/" + run.Name + "/approve"
		if w := e.do("POST", url, "", asCost("scopedop")); w.Code != 403 {
			t.Errorf("%s: %d want 403 %s", name, w.Code, w.Body.String())
		}
		if w := e.do("POST", url, "", asCost("oper")); w.Code == 403 {
			t.Errorf("%s: unrestricted operator refused", name)
		}
	}
}

// The console reads this to send a restricted account's namespace.
func TestSessionReportsAccountNamespaces(t *testing.T) {
	e := newAccelEnv(t)
	for who, want := range map[string]string{"scoped": "payments", "scopedop": "payments", "viewer": "", "admin": ""} {
		w := e.do("GET", "/api/v1/session", "", asCost(who))
		var s struct{ Namespaces []string }
		decodeInto(t, w, &s)
		if w.Code != 200 || strings.Join(s.Namespaces, ",") != want {
			t.Errorf("%s: %d %v want %q", who, w.Code, s.Namespaces, want)
		}
	}
}
