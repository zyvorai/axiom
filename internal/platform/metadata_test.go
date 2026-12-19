package platform

import (
	"context"
	"net/http"
	"reflect"
	"strings"
	"testing"
)

func TestValidateMetadataKey(t *testing.T) {
	good := []string{"team", "app.kubernetes.io/name", "example.com/owner", "a", "A_b-c.d", strings.Repeat("a", 63), strings.Repeat("a", 63) + "/x"}
	for _, k := range good {
		if err := ValidateMetadataKey(k); err != nil {
			t.Errorf("%q should be valid: %v", k, err)
		}
	}
	bad := []string{"", "-lead", "trail-", "a b", "a/b/c", "/name", "Example.com/x", strings.Repeat("a", 64), strings.Repeat("a", 254) + "/x", "pre.fix/", "ünï"}
	for _, k := range bad {
		if err := ValidateMetadataKey(k); err == nil {
			t.Errorf("%q should be rejected", k)
		} else if HTTPStatus(err) != http.StatusBadRequest {
			t.Errorf("%q: status %d, want 400", k, HTTPStatus(err))
		}
	}
}

func TestValidateLabelValue(t *testing.T) {
	for _, v := range []string{"", "core", "v1.2.3", "a_b-c.d", strings.Repeat("x", 63)} {
		if err := ValidateLabelValue("k", v); err != nil {
			t.Errorf("%q should be valid: %v", v, err)
		}
	}
	for _, v := range []string{"-x", "x-", "has space", strings.Repeat("x", 64), "a/b", "x\n"} {
		if err := ValidateLabelValue("k", v); err == nil {
			t.Errorf("%q should be rejected", v)
		}
	}
}

func TestMetadataPatchValidate(t *testing.T) {
	ok := MetadataPatch{Labels: MetadataChange{Set: map[string]string{"team": "core"}, Remove: []string{"old"}}, Annotations: MetadataChange{Set: map[string]string{"example.com/note": "anything goes: spaces, ünïcode"}}}
	if err := ok.Validate(); err != nil {
		t.Fatalf("valid patch rejected: %v", err)
	}
	cases := map[string]MetadataPatch{
		"empty":            {},
		"bad label value":  {Labels: MetadataChange{Set: map[string]string{"team": "has space"}}},
		"set and remove":   {Labels: MetadataChange{Set: map[string]string{"a": "b"}, Remove: []string{"a"}}},
		"duplicate remove": {Annotations: MetadataChange{Remove: []string{"a", "a"}}},
		"reserved k8s":     {Labels: MetadataChange{Set: map[string]string{"kubernetes.io/hostname": "x"}}},
		"reserved subdom":  {Annotations: MetadataChange{Remove: []string{"node.alpha.kubernetes.io/ttl"}}},
		"reserved axiom":   {Annotations: MetadataChange{Set: map[string]string{"axiom.zyvor.dev/sealed": "no"}}},
		"too big":          {Annotations: MetadataChange{Set: map[string]string{"big": strings.Repeat("x", 300*1024)}}},
	}
	for name, p := range cases {
		err := p.Validate()
		if err == nil {
			t.Errorf("%s: want an error", name)
			continue
		}
		if HTTPStatus(err) != http.StatusBadRequest {
			t.Errorf("%s: status %d, want 400", name, HTTPStatus(err))
		}
	}
	// the recommended app.kubernetes.io labels stay editable
	if err := (MetadataPatch{Labels: MetadataChange{Set: map[string]string{"app.kubernetes.io/part-of": "shop"}}}).Validate(); err != nil {
		t.Errorf("app.kubernetes.io is editable: %v", err)
	}
	// too many changes in one request
	many := map[string]string{}
	for i := 0; i <= maxMetadataEdits; i++ {
		many["k"+strings.Repeat("x", i%5)+string(rune('a'+i%26))+strings.Repeat("y", i/26)] = "v"
	}
	if err := (MetadataPatch{Labels: MetadataChange{Set: many}}).Validate(); err == nil {
		t.Errorf("more than %d changes should be rejected", maxMetadataEdits)
	}
}

func TestMetadataPatchSummaryHasKeysNotValues(t *testing.T) {
	p := MetadataPatch{Annotations: MetadataChange{Set: map[string]string{"example.com/token": "s3cret-value"}, Remove: []string{"old"}}, Labels: MetadataChange{Set: map[string]string{"team": "core"}}}
	s := p.Summary()
	if strings.Contains(s, "s3cret-value") || strings.Contains(s, "core") {
		t.Fatalf("summary leaks values: %q", s)
	}
	for _, want := range []string{"labels set team", "annotations set example.com/token removed old"} {
		if !strings.Contains(s, want) {
			t.Errorf("summary %q lacks %q", s, want)
		}
	}
}

func TestDemoPatchMetadataRoundTripAndUndo(t *testing.T) {
	d := NewDemoProvider()
	ctx := context.Background()
	patch := MetadataPatch{
		Labels:      MetadataChange{Set: map[string]string{"team": "payments", "tier": "gold"}},
		Annotations: MetadataChange{Set: map[string]string{"example.com/runbook": "https://wiki/x"}},
	}
	for _, c := range []struct{ kind, ns, name string }{
		{"Deployment", "payments", "payments-api"},
		{"statefulset", "data", "redis"},
		{"DaemonSet", "observability", "log-shipper"},
		{"Node", "", "axiom-01"},
		{"Namespace", "", "payments"},
	} {
		before, err := d.PatchMetadata(ctx, c.kind, c.ns, c.name, MetadataPatch{Labels: MetadataChange{Set: map[string]string{"probe": "1"}}})
		if err != nil {
			t.Fatalf("%s: %v", c.kind, err)
		}
		if _, err := d.PatchMetadata(ctx, c.kind, c.ns, c.name, MetadataPatch{Labels: MetadataChange{Remove: []string{"probe"}}}); err != nil {
			t.Fatal(err)
		}
		res, err := d.PatchMetadata(ctx, c.kind, c.ns, c.name, patch)
		if err != nil {
			t.Fatalf("%s: %v", c.kind, err)
		}
		if res.Labels["team"] != "payments" || res.Annotations["example.com/runbook"] != "https://wiki/x" {
			t.Fatalf("%s: edit not applied: %+v", c.kind, res)
		}
		// system-owned keys the editor never touched survive
		for k := range before.Labels {
			if ReservedMetadataKey(k) && res.Labels[k] != before.Labels[k] {
				t.Errorf("%s: reserved label %s changed", c.kind, k)
			}
		}
		// Undo = the inverse change, built from what was there before
		undo := MetadataPatch{Labels: MetadataChange{Remove: []string{"team", "tier"}}, Annotations: MetadataChange{Remove: []string{"example.com/runbook"}}}
		back, err := d.PatchMetadata(ctx, c.kind, c.ns, c.name, undo)
		if err != nil {
			t.Fatal(err)
		}
		delete(before.Labels, "probe")
		if !reflect.DeepEqual(back.Labels, before.Labels) {
			t.Errorf("%s: undo did not restore labels: %v vs %v", c.kind, back.Labels, before.Labels)
		}
	}
}

func TestDemoPatchMetadataIsVisibleInReads(t *testing.T) {
	d := NewDemoProvider()
	ctx := context.Background()
	if _, err := d.PatchMetadata(ctx, "Deployment", "commerce", "checkout", MetadataPatch{Labels: MetadataChange{Set: map[string]string{"team": "web"}}, Annotations: MetadataChange{Set: map[string]string{"note": "hi"}}}); err != nil {
		t.Fatal(err)
	}
	det, err := d.GetResource(ctx, "commerce", "Deployment", "checkout")
	if err != nil {
		t.Fatal(err)
	}
	if det.Labels["team"] != "web" || det.Annotations["note"] != "hi" {
		t.Errorf("GetResource does not show the edit: %+v %+v", det.Labels, det.Annotations)
	}
	if det.Labels[IntentAnnotation] == "" {
		t.Errorf("an unrelated label was lost: %v", det.Labels)
	}
	if _, err := d.PatchMetadata(ctx, "Node", "", "gpu-01", MetadataPatch{Labels: MetadataChange{Set: map[string]string{"pool": "gpu"}}}); err != nil {
		t.Fatal(err)
	}
	nodes, _ := d.ListNodes(ctx)
	found := false
	for _, n := range nodes {
		if n.Name == "gpu-01" {
			found = n.Labels["pool"] == "gpu" && n.Labels["kubernetes.io/hostname"] == "gpu-01"
		}
	}
	if !found {
		t.Errorf("node list does not show the edited label next to the system ones")
	}
}

func TestDemoPatchMetadataErrors(t *testing.T) {
	d := NewDemoProvider()
	ctx := context.Background()
	good := MetadataPatch{Labels: MetadataChange{Set: map[string]string{"a": "b"}}}
	for name, c := range map[string]struct {
		kind, ns, n string
		want        int
	}{
		"unknown workload":  {"Deployment", "payments", "nope", http.StatusNotFound},
		"unknown node":      {"Node", "", "nope", http.StatusNotFound},
		"unknown namespace": {"Namespace", "", "nope", http.StatusNotFound},
		"unsupported kind":  {"Pod", "payments", "x", http.StatusBadRequest},
	} {
		_, err := d.PatchMetadata(ctx, c.kind, c.ns, c.n, good)
		if err == nil || HTTPStatus(err) != c.want {
			t.Errorf("%s: err=%v status=%d, want %d", name, err, HTTPStatus(err), c.want)
		}
	}
	if _, err := d.PatchMetadata(ctx, "Deployment", "payments", "payments-api", MetadataPatch{Labels: MetadataChange{Set: map[string]string{"app.kubernetes.io/../x": "b"}}}); err == nil {
		t.Errorf("an invalid key must be rejected before anything changes")
	}
}
