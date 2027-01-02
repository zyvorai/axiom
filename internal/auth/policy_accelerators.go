package auth

// queryNamespacedPaths are reads that are scoped by ?namespace= alone: they
// report namespaced objects, and their handlers filter to that namespace.
var queryNamespacedPaths = map[string]bool{
	"/api/v1/accelerators":             true,
	"/api/v1/alertmanager/alerts":      true,
	"/api/v1/alertmanager/silences":    true,
	"/api/v1/certificates":             true,
	"/api/v1/cost":                     true,
	"/api/v1/dra":                      true,
	"/api/v1/gateway-api":              true,
	"/api/v1/haven/admin":              true,
	"/api/v1/persistentvolumes":        true,
	"/api/v1/rollouts":                 true,
	"/api/v1/security/vulnerabilities": true,
}

// isQueryNamespacedPath reports whether path is one of queryNamespacedPaths.
// The match is exact on purpose. Adding "/api/v1/accelerators" to
// namespacedResourcePrefixes would also cover POST .../rightsizing/apply, whose
// target namespace is in the body, so a restricted operator could pass the
// guard with ?namespace=<own namespace>.
func isQueryNamespacedPath(path string) bool {
	return queryNamespacedPaths[path]
}
