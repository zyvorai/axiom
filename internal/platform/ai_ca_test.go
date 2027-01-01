package platform

import (
	"context"
	"encoding/pem"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"
)

func TestAIClientPrivateCA(t *testing.T) {
	srv := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"ok"}}]}`))
	}))
	defer srv.Close()
	cfg := AIConfig{Provider: AIProviderOpenAI, BaseURL: srv.URL + "/v1", Model: "m"}
	complete := func() error {
		cl, err := NewAIClient(cfg)
		if err != nil {
			return err
		}
		_, err = cl.Complete(context.Background(), "s", "u")
		return err
	}
	dir := t.TempDir()
	write := func(name string, data []byte) string {
		p := filepath.Join(dir, name)
		if err := os.WriteFile(p, data, 0o600); err != nil {
			t.Fatal(err)
		}
		return p
	}

	t.Setenv(aiCAFileEnv, "")
	if err := complete(); err == nil {
		t.Fatal("an untrusted certificate must be refused")
	}
	t.Setenv(aiCAFileEnv, write("ca.crt", pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: srv.Certificate().Raw})))
	if err := complete(); err != nil {
		t.Fatalf("with the CA file: %v", err)
	}
	for _, bad := range []string{filepath.Join(dir, "missing"), write("junk", []byte("not a certificate"))} {
		t.Setenv(aiCAFileEnv, bad)
		if _, err := NewAIClient(cfg); err == nil {
			t.Fatalf("%s must be rejected", bad)
		}
	}
}
