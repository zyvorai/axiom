package api

import (
	"errors"
	"net/http"
	"strings"

	"github.com/zyvorai/axiom/internal/auth"
	"github.com/zyvorai/axiom/internal/platform"
)

// The auth guard authorizes the namespaces a request names in its URL. These
// helpers cover what it cannot see: namespaces in a JSON body, objects a plan
// will act on, and path values that would change which object is addressed.

// namespaceRestricted reports whether the caller is limited to some namespaces.
func namespaceRestricted(r *http.Request) bool {
	return !auth.NamespaceAllowed(r.Context(), "")
}

// allowNamespaces writes a 403 and reports false unless the caller may act in
// every one of the namespaces.
func allowNamespaces(w http.ResponseWriter, r *http.Request, namespaces ...string) bool {
	for _, ns := range namespaces {
		if !auth.NamespaceAllowed(r.Context(), ns) {
			fail(w, http.StatusForbidden, errNamespaceRestricted)
			return false
		}
	}
	return true
}

// denyRestricted writes a 403 and reports true for a namespace-restricted
// caller, for operations that cannot be confined to a namespace.
func denyRestricted(w http.ResponseWriter, r *http.Request) bool {
	if !namespaceRestricted(r) {
		return false
	}
	fail(w, http.StatusForbidden, errNamespaceRestricted)
	return true
}

// plainSegments writes a 400 and reports false if a path value is "." or ".."
// or holds an escaped slash. Some Kubernetes calls join these into the request
// path, where they would reach a different object than the one authorized.
func plainSegments(w http.ResponseWriter, values ...string) bool {
	for _, v := range values {
		if v == "." || v == ".." || strings.ContainsAny(v, `/\%`) {
			fail(w, http.StatusBadRequest, errors.New("invalid path segment"))
			return false
		}
	}
	return true
}

// allowAgentRun checks, for a restricted caller, that approving the run only
// acts inside its namespaces. It writes the response when it returns false.
func (s *Server) allowAgentRun(w http.ResponseWriter, r *http.Request, ns, name string) bool {
	if !namespaceRestricted(r) {
		return true
	}
	run, err := s.provider.GetAgentRun(r.Context(), ns, name)
	if err != nil {
		fail(w, http.StatusNotFound, err)
		return false
	}
	namespaces, clusterScoped := platform.AgentRunReach(run)
	if clusterScoped {
		fail(w, http.StatusForbidden, errNamespaceRestricted)
		return false
	}
	return allowNamespaces(w, r, namespaces...)
}
