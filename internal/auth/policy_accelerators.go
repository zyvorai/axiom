package auth

// isQueryNamespacedPath reports the GPU inventory reads that are scoped by
// ?namespace= alone: they list GPU pods, quotas and ResourceClaims, and the
// handlers filter to that namespace. The match is exact on purpose. Adding
// "/api/v1/accelerators" to namespacedResourcePrefixes would also cover
// POST .../rightsizing/apply, whose target namespace is in the body, so a
// restricted operator could pass the guard with ?namespace=<own namespace>.
func isQueryNamespacedPath(path string) bool {
	return path == "/api/v1/accelerators" || path == "/api/v1/dra"
}
