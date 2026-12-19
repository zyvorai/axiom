package api

import (
	"strings"
	"testing"

	"github.com/zyvorai/axiom/internal/platform"
)

func TestPatchMetadataEndpoints(t *testing.T) {
	e := newCostEnv(t, platform.NewMemoryCostBudgetStore())
	body := jsonBody(platform.MetadataPatch{
		Labels:      platform.MetadataChange{Set: map[string]string{"team": "core"}},
		Annotations: platform.MetadataChange{Set: map[string]string{"example.com/secret-note": "do-not-log-me"}},
	})
	paths := map[string]string{
		"workload":  "/api/v1/workloads/payments/Deployment/payments-api/metadata",
		"node":      "/api/v1/nodes/axiom-02/metadata",
		"namespace": "/api/v1/namespaces/payments/metadata",
	}

	// the viewer role is read-only, like every other write
	for name, p := range paths {
		if w := e.do("PATCH", p, body, asCost("viewer")); w.Code != 403 {
			t.Errorf("%s: viewer got %d, want 403", name, w.Code)
		}
	}
	// a namespace-restricted account may not touch nodes or namespaces, nor another namespace's workload
	if w := e.do("PATCH", paths["node"], body, asCost("scopedop")); w.Code != 403 {
		t.Errorf("scoped operator on a node: %d, want 403", w.Code)
	}
	if w := e.do("PATCH", paths["namespace"], body, asCost("scopedop")); w.Code != 403 {
		t.Errorf("scoped operator on a namespace: %d, want 403", w.Code)
	}
	if w := e.do("PATCH", "/api/v1/workloads/commerce/Deployment/checkout/metadata", body, asCost("scopedop")); w.Code != 403 {
		t.Errorf("scoped operator on another namespace's workload: %d, want 403", w.Code)
	}

	// an operator may edit all three, and the result echoes the new maps
	for name, p := range paths {
		w := e.do("PATCH", p, body, asCost("operator"))
		if w.Code != 200 {
			t.Fatalf("%s: operator got %d %s", name, w.Code, w.Body.String())
		}
		var res platform.MetadataResult
		decodeInto(t, w, &res)
		if res.Labels["team"] != "core" || res.Annotations["example.com/secret-note"] != "do-not-log-me" {
			t.Errorf("%s: %+v", name, res)
		}
	}
	// a namespace-restricted operator can edit a workload in its own namespace
	if w := e.do("PATCH", paths["workload"], body, asCost("scopedop")); w.Code != 200 {
		t.Errorf("scoped operator in its own namespace: %d %s", w.Code, w.Body.String())
	}

	// audited by key name, never by value
	var found bool
	for _, a := range platform.ListAxiomAudit() {
		if a.Action == "metadata.patch" && a.Target == "payments/Deployment/payments-api" {
			found = true
			if strings.Contains(a.Detail, "do-not-log-me") || !strings.Contains(a.Detail, "example.com/secret-note") {
				t.Errorf("audit detail %q", a.Detail)
			}
		}
	}
	if !found {
		t.Error("no metadata.patch audit entry")
	}

	// validation and lookups
	if w := e.do("PATCH", paths["workload"], jsonBody(platform.MetadataPatch{Labels: platform.MetadataChange{Set: map[string]string{"team": "not valid!"}}}), asCost("operator")); w.Code != 400 {
		t.Errorf("bad label value: %d", w.Code)
	}
	if w := e.do("PATCH", paths["node"], jsonBody(platform.MetadataPatch{Labels: platform.MetadataChange{Set: map[string]string{"kubernetes.io/hostname": "x"}}}), asCost("operator")); w.Code != 400 {
		t.Errorf("reserved key: %d", w.Code)
	}
	if w := e.do("PATCH", "/api/v1/nodes/nope/metadata", body, asCost("operator")); w.Code != 404 {
		t.Errorf("unknown node: %d", w.Code)
	}
	if w := e.do("PATCH", paths["node"], "{not json", asCost("operator")); w.Code != 400 {
		t.Errorf("bad body: %d", w.Code)
	}
	if w := e.do("PATCH", paths["node"], "", asCost("operator")); w.Code != 400 {
		t.Errorf("empty body: %d", w.Code)
	}
}
