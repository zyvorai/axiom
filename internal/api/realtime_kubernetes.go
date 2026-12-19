//go:build kubernetes

package api

import (
	"errors"
	"github.com/zyvorai/axiom/internal/platform"
	"net/http"
)

// podProxy reports the separate pod proxy origin's mode ("" when off; see
// podProxyCapabilities).
func RegisterRealtime(mux *http.ServeMux, provider platform.Provider, podProxy func() string) {
	mux.HandleFunc("GET /api/v1/realtime/capabilities", func(w http.ResponseWriter, r *http.Request) {
		// A kubernetes-tagged binary can still run the demo provider
		// (AXIOM_MODE=demo); there is no cluster to exec into, so only offer
		// the interactive terminal when the live provider is Kubernetes.
		_, live := platform.CurrentKubernetesProvider(r.Context(), provider)
		mode := "demo"
		if live {
			mode = "kubernetes"
		}
		writeJSON(w, 200, podProxyCapabilities(map[string]any{"interactiveExec": live, "logFollow": true, "mode": mode}, podProxy))
	})
	mux.HandleFunc("GET /api/v1/pods/{namespace}/{name}/terminal", func(w http.ResponseWriter, r *http.Request) {
		p, ok := platform.CurrentKubernetesProvider(r.Context(), provider)
		if !ok {
			fail(w, 500, errors.New("interactive terminal requires Kubernetes provider"))
			return
		}
		platform.RecordAxiomAudit("pod.terminal", r.PathValue("namespace")+"/"+r.PathValue("name"), r.URL.Query().Get("container"), auditUserFromRequest(r))
		// ExecWS upgrades the connection; errors before upgrade leave no body,
		// errors after upgrade are already on the wire / close the socket.
		_ = p.ExecWS(r.Context(), w, r, r.PathValue("namespace"), r.PathValue("name"), r.URL.Query().Get("container"), r.URL.Query().Get("shell"))
	})
}
