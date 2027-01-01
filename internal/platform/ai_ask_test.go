package platform

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestAskSnapshotHasGPUAndInventory(t *testing.T) {
	a := NewAIAssistant(NewDemoProvider(), Integrations{AIModel: "m"}, false)
	p, err := a.PrepareAsk(context.Background(), AIAskRequest{Question: "which pods use GPUs?"})
	if err != nil {
		t.Fatal(err)
	}
	for _, want := range []string{
		"User question: which pods use GPUs?", "Scope: whole cluster", "## Cluster totals",
		"## GPU and DCGM summary", "dcgm average gpu utilisation: 12%", "## GPU nodes", "gpu-01",
		"## GPU pods", "ml/train-job-0", "## GPU quotas and rightsizing", "ml-gpu-quota",
		"## Nodes", "## Workloads", "## Pods", "## Warning events", "## Virtual machines", "## Volumes",
	} {
		if !strings.Contains(p.Prompt, want) {
			t.Errorf("prompt lacks %q:\n%s", want, p.Prompt)
		}
	}
	if len(p.Prompt) > aiMaxPromptBytes+200 {
		t.Errorf("prompt too large: %d", len(p.Prompt))
	}
}

func TestAskScopedLeavesOutOtherNamespaces(t *testing.T) {
	a := NewAIAssistant(NewDemoProvider(), Integrations{AIModel: "m", AIRedactOff: true}, false)
	p, err := a.PrepareAsk(context.Background(), AIAskRequest{Namespace: "observability", Question: "what is wrong?"})
	if err != nil {
		t.Fatal(err)
	}
	// ml holds the demo's pending GPU job, quota and rightsizing hint.
	for _, bad := range []string{"ml/", "ml-gpu-quota", "## Cluster totals", "idle hint"} {
		if strings.Contains(p.Prompt, bad) {
			t.Errorf("scoped prompt contains %q:\n%s", bad, p.Prompt)
		}
	}
	if !strings.Contains(p.Prompt, "observability/") {
		t.Errorf("scoped prompt lacks its own namespace:\n%s", p.Prompt)
	}
}

func TestAskAgainstMockEndpointSendsNoSecrets(t *testing.T) {
	var path, auth, body string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		b, _ := io.ReadAll(r.Body)
		path, auth, body = r.URL.Path, r.Header.Get("Authorization"), string(b)
		_ = json.NewEncoder(w).Encode(map[string]any{"choices": []any{map[string]any{"message": map[string]any{"content": "two GPU pods"}}}})
	}))
	defer srv.Close()

	const key = "plain-looking-endpoint-key"
	a := NewAIAssistant(NewDemoProvider(), Integrations{AIModel: "local-model", AIBaseURL: srv.URL + "/v1", AIAPIKey: key}, false)
	res, err := a.Ask(context.Background(), AIAskRequest{Question: "how many GPUs? password=hunter2-private key " + key})
	if err != nil {
		t.Fatal(err)
	}
	if res.Answer != "two GPU pods" || path != "/v1/chat/completions" || auth != "Bearer "+key {
		t.Fatalf("answer=%q path=%q auth=%q", res.Answer, path, auth)
	}
	for _, bad := range []string{key, "hunter2-private"} {
		if strings.Contains(body, bad) {
			t.Errorf("request body leaked %q", bad)
		}
	}
	if !strings.Contains(body, "GPU nodes") || strings.Contains(body, `"tools"`) {
		t.Errorf("unexpected request body: %s", body)
	}
}

func TestAskPreviewContactsNothingAndValidates(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
		t.Error("the model endpoint must not be contacted")
	}))
	defer srv.Close()
	a := NewAIAssistant(NewDemoProvider(), Integrations{AIModel: "m", AIBaseURL: srv.URL}, false)
	if res, err := a.Ask(context.Background(), AIAskRequest{Preview: true}); err != nil || res.Answer != "" {
		t.Fatalf("preview: %v %q", err, res.Answer)
	}
	for _, req := range []AIAskRequest{{Question: "  "}, {Question: strings.Repeat("q", aiMaxQuestionChars+1)}} {
		if _, err := a.Ask(context.Background(), req); HTTPStatus(err) != http.StatusBadRequest {
			t.Errorf("want 400, got %v", err)
		}
	}
}

func TestAskRowsCapsAndSaysSo(t *testing.T) {
	rows := make([]string, aiMaxRows+5)
	for i := range rows {
		rows[i] = "row"
	}
	if out := askRows(rows); !strings.Contains(out, "5 more not shown") {
		t.Fatalf("missing truncation note: %s", out)
	}
}
