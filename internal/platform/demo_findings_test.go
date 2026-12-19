package platform

import (
	"context"
	"testing"
)

// Every namespace a demo health finding links to must exist in the demo namespace list,
// otherwise the Overview link opens "Namespace was not found".
func TestDemoFindingNamespacesExist(t *testing.T) {
	ctx := context.Background()
	d := NewDemoProvider()
	nss, err := d.ListNamespaces(ctx)
	if err != nil {
		t.Fatal(err)
	}
	have := map[string]bool{}
	for _, n := range nss {
		have[n.Name] = true
	}
	report, err := d.ClusterHealth(ctx, "")
	if err != nil {
		t.Fatal(err)
	}
	if len(report.Findings) == 0 {
		t.Fatal("expected demo findings")
	}
	for _, f := range report.Findings {
		if f.Namespace != "" && !have[f.Namespace] {
			t.Errorf("finding %q links to namespace %q, which is not in the demo namespace list", f.Title, f.Namespace)
		}
	}
}
