package api

import (
	"net/http"

	"github.com/zyvorai/axiom/internal/platform"
)

// listCloud serves GET /api/v1/cloud: provider, region, zone, instance type and node pool derived
// from node and volume metadata Kubernetes already holds. No cloud API is called.
func (s *Server) listCloud(w http.ResponseWriter, r *http.Request) {
	v, err := platform.GetCloud(r.Context(), s.provider)
	respond(w, v, err)
}
