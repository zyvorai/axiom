//go:build kubernetes

package api

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/zyvorai/axiom/internal/platform"
)

// A kubernetes-tagged binary started with AXIOM_MODE=demo has no cluster to
// exec into, so the capabilities must not offer the interactive terminal.
func TestRealtimeCapabilitiesDemoProviderOnKubernetesBuild(t *testing.T) {
	mux := http.NewServeMux()
	RegisterRealtime(mux, platform.NewDemoProvider(), func() string { return "" })
	rec := httptest.NewRecorder()
	mux.ServeHTTP(rec, httptest.NewRequest("GET", "/api/v1/realtime/capabilities", nil))
	if rec.Code != 200 {
		t.Fatalf("status %d", rec.Code)
	}
	var got map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got["interactiveExec"] != false || got["mode"] != "demo" {
		t.Fatalf("demo provider on a kubernetes build: %v", got)
	}
}
