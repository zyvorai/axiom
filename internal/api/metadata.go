package api

import (
	"errors"
	"net/http"

	"github.com/zyvorai/axiom/internal/auth"
	"github.com/zyvorai/axiom/internal/platform"
)

// patchMetadata edits metadata.labels / metadata.annotations of a workload, node or namespace as a
// merge patch: {"labels":{"set":{"team":"core"},"remove":["old"]},"annotations":{...}}. Writes are
// refused to the viewer role by the method rules in internal/auth (PATCH), restricted identities may
// only touch workloads in their namespaces, and each edit is audited by key name (never by value).
func (s *Server) patchMetadata(kind string) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		var patch platform.MetadataPatch
		if err := decode(r, &patch); err != nil {
			fail(w, http.StatusBadRequest, errors.New("invalid request body: "+err.Error()))
			return
		}
		ns, name := "", r.PathValue("name")
		k := kind
		if kind == "" { // workload route: the kind is in the path
			ns, k = r.PathValue("namespace"), r.PathValue("kind")
			if !auth.NamespaceAllowed(r.Context(), ns) {
				fail(w, http.StatusForbidden, errors.New("namespace is not available to this account"))
				return
			}
		}
		res, err := s.provider.PatchMetadata(r.Context(), k, ns, name, patch)
		if err != nil {
			fail(w, platform.HTTPStatus(err), err)
			return
		}
		target := res.Kind + "/" + res.Name
		if res.Namespace != "" {
			target = res.Namespace + "/" + target
		}
		platform.RecordAxiomAudit("metadata.patch", target, patch.Summary(), s.auditUser(r))
		resource := "workload"
		switch res.Kind {
		case "Node":
			resource = "node"
		case "Namespace":
			resource = "namespace"
		}
		EmitStateChanged(resource, "metadata")
		writeJSON(w, http.StatusOK, res)
	}
}
