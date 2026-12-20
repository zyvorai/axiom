package api

import (
	"encoding/json"
	"strings"
	"testing"

	"github.com/zyvorai/axiom/internal/platform"
)

func TestCloudEndpointDemoIsAMultiCloudSample(t *testing.T) {
	h := New(platform.NewDemoProvider(), "demo", "demo", "demo", "")
	w := request(t, h, "GET", "/api/v1/cloud", "")
	if w.Code != 200 {
		t.Fatalf("cloud: %d %s", w.Code, w.Body.String())
	}
	var v platform.CloudView
	if err := json.Unmarshal(w.Body.Bytes(), &v); err != nil {
		t.Fatal(err)
	}
	if !v.Available || !v.Sample || len(v.Providers) < 4 || len(v.Pools) == 0 || len(v.SingleZone) == 0 {
		t.Fatalf("unexpected view: %s", w.Body.String())
	}
	// no money, no credentials, no cloud API: the body names none of them
	for _, bad := range []string{"price", "cost", "secret", "token"} {
		if strings.Contains(strings.ToLower(w.Body.String()), "\""+bad) {
			t.Errorf("response has a %q field", bad)
		}
	}
	if w := request(t, h, "POST", "/api/v1/cloud", ""); w.Code == 200 {
		t.Errorf("the view is read-only, POST answered %d", w.Code)
	}
}
