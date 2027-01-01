package api

import (
	"strings"
	"testing"

	"github.com/zyvorai/axiom/internal/platform"
)

// The demo data has GPU pods, a GPU quota, waste rows and a DRA ResourceClaim
// in the "ml" namespace. The cost env's restricted accounts may only see
// "payments".
func newAccelEnv(t *testing.T) *idEnv {
	t.Helper()
	return newCostEnv(t, platform.NewMemoryCostBudgetStore())
}

var accelForeign = []string{"train-job-0", "ml-gpu-quota", "training-gpu", `"namespace":"ml"`, `"namespace": "ml"`}

func assertNoForeign(t *testing.T, what, body string) {
	t.Helper()
	for _, s := range accelForeign {
		if strings.Contains(body, s) {
			t.Errorf("%s leaks %q: %s", what, s, body)
		}
	}
}

func TestAcceleratorDataIsNamespaceScoped(t *testing.T) {
	e := newAccelEnv(t)
	for _, path := range []string{"/api/v1/accelerators", "/api/v1/dra"} {
		for _, who := range []string{"scoped", "scopedop"} {
			for _, q := range []string{"", "?namespace=", "?namespace=all", "?namespace=ml", "?namespace=payments&namespace=ml"} {
				w := e.do("GET", path+q, "", asCost(who))
				if w.Code != 403 {
					t.Errorf("%s GET %s%s: %d want 403", who, path, q, w.Code)
					assertNoForeign(t, who+" "+path+q, w.Body.String())
				}
			}
			w := e.do("GET", path+"?namespace=payments", "", asCost(who))
			if w.Code != 200 {
				t.Errorf("%s GET %s own namespace: %d %s", who, path, w.Code, w.Body.String())
			}
			assertNoForeign(t, who+" "+path+"?namespace=payments", w.Body.String())
		}
		// Unrestricted accounts still see everything.
		for _, q := range []string{"", "?namespace=all", "?namespace=ml"} {
			w := e.do("GET", path+q, "", asCost("viewer"))
			if w.Code != 200 || !strings.Contains(w.Body.String(), `"ml"`) {
				t.Errorf("viewer GET %s%s: %d %s", path, q, w.Code, w.Body.String())
			}
		}
	}
}

func TestAcceleratorsReportScopedToNamespace(t *testing.T) {
	e := newAccelEnv(t)

	var all, ml, none platform.AcceleratorsReport
	decodeInto(t, e.do("GET", "/api/v1/accelerators", "", asCost("viewer")), &all)
	decodeInto(t, e.do("GET", "/api/v1/accelerators?namespace=ml", "", asCost("viewer")), &ml)
	decodeInto(t, e.do("GET", "/api/v1/accelerators?namespace=payments", "", asCost("scoped")), &none)

	if len(ml.Pods) == 0 || len(ml.Quotas) == 0 || len(ml.Waste) == 0 {
		t.Fatalf("ml scope lost its own data: %+v", ml)
	}
	for _, p := range ml.Pods {
		if p.Namespace != "ml" {
			t.Errorf("foreign pod %+v", p)
		}
	}
	if len(none.Pods) != 0 || len(none.Quotas) != 0 || len(none.Waste) != 0 {
		t.Errorf("payments has no GPU objects: %+v", none)
	}
	// The pod count and summary must not carry the cluster-wide number.
	if none.Counts["pods"] != 0 || !strings.Contains(none.Summary, "0 GPU pod(s)") {
		t.Errorf("counts/summary not scoped: %v %q", none.Counts, none.Summary)
	}
	if none.Counts["gpus"] != all.Counts["gpus"] || len(none.Nodes) != len(all.Nodes) {
		t.Errorf("node inventory is cluster-scoped and should be unchanged: %+v", none)
	}
}

// Restricted accounts must not reach the same data through MCP, nor gain the
// rightsizing write by naming their own namespace in the query.
func TestAcceleratorSiblingsDeniedToRestricted(t *testing.T) {
	e := newAccelEnv(t)
	for _, who := range []string{"scoped", "scopedop"} {
		for _, tool := range []string{"list_accelerators", "list_dra"} {
			body := `{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"` + tool + `","arguments":{}}}`
			for _, url := range []string{"/api/v1/mcp", "/api/v1/mcp?namespace=payments"} {
				if w := e.do("POST", url, body, asCost(who)); w.Code != 403 {
					t.Errorf("%s MCP %s %s: %d want 403", who, tool, url, w.Code)
				}
			}
		}
		apply := `{"namespace":"ml","kind":"Deployment","name":"inference"}`
		for _, url := range []string{"/api/v1/accelerators/rightsizing/apply", "/api/v1/accelerators/rightsizing/apply?namespace=payments"} {
			if w := e.do("POST", url, apply, asCost(who)); w.Code != 403 {
				t.Errorf("%s POST %s: %d want 403", who, url, w.Code)
			}
		}
	}
}
