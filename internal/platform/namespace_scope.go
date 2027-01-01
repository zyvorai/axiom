package platform

import "strings"

// Narrowing of cluster-wide reads to one namespace. In each, "" and "all"
// return the input unchanged. Cluster-scoped objects stay unless noted.

func everyNamespace(ns string) bool { return ns == "" || strings.EqualFold(ns, "all") }

// ForNamespace keeps one namespace's certificates, issuers and failures, and
// the ClusterIssuers.
func (inv CertManagerInventory) ForNamespace(ns string) CertManagerInventory {
	if everyNamespace(ns) {
		return inv
	}
	inv.Certificates = filterNS(ns, inv.Certificates, func(c CertManagerCertificate) string { return c.Namespace })
	inv.Failures = filterNS(ns, inv.Failures, func(f CertManagerFailure) string { return f.Namespace })
	issuers := []CertManagerIssuer{}
	for _, i := range inv.Issuers {
		if i.Kind == "ClusterIssuer" || i.Namespace == ns {
			issuers = append(issuers, i)
		}
	}
	inv.Issuers = issuers
	return inv
}

// ForNamespace keeps one namespace's Gateways, routes and ReferenceGrants.
func (inv GatewayAPIInventory) ForNamespace(ns string) GatewayAPIInventory {
	if everyNamespace(ns) {
		return inv
	}
	inv.Gateways = filterNS(ns, inv.Gateways, func(g GWGatewayInfo) string { return g.Namespace })
	inv.Routes = filterNS(ns, inv.Routes, func(r GWRouteInfo) string { return r.Namespace })
	inv.ReferenceGrants = filterNS(ns, inv.ReferenceGrants, func(g GWReferenceGrant) string { return g.Namespace })
	return inv
}

// ForNamespace keeps one namespace's Rollouts and Canaries.
func (inv RolloutsInventory) ForNamespace(ns string) RolloutsInventory {
	if everyNamespace(ns) {
		return inv
	}
	inv.Rollouts = filterNS(ns, inv.Rollouts, func(r ArgoRollout) string { return r.Namespace })
	inv.Canaries = filterNS(ns, inv.Canaries, func(c FlaggerCanary) string { return c.Namespace })
	return inv
}

// ForNamespace keeps one namespace's cost rows. The total becomes that
// namespace's cost, and the cluster's idle and unallocated buckets are dropped.
func (e CostEstimate) ForNamespace(ns string) CostEstimate {
	if everyNamespace(ns) {
		return e
	}
	e.Namespaces = filterNS(ns, e.Namespaces, func(n NamespaceCost) string { return n.Namespace })
	e.Workloads = filterNS(ns, e.Workloads, func(w WorkloadCost) string { return w.Namespace })
	var total float64
	for _, n := range e.Namespaces {
		total += n.MonthlyUSD
	}
	e.TotalMonthlyUSD = round1(total)
	e.IdleMonthlyUSD, e.UnallocatedMonthlyUSD = 0, 0
	return e
}

// PersistentVolumesForNamespace keeps the volumes claimed from one namespace.
// Unclaimed volumes are dropped.
func PersistentVolumesForNamespace(ns string, all []PersistentVolumeSummary) []PersistentVolumeSummary {
	return filterNS(ns, all, func(v PersistentVolumeSummary) string {
		claimNS, _, _ := strings.Cut(v.Claim, "/")
		return claimNS
	})
}

// FiringAlertsForNamespace keeps the alerts labelled with one namespace.
func FiringAlertsForNamespace(ns string, all []FiringAlert) []FiringAlert {
	return filterNS(ns, all, func(a FiringAlert) string { return a.Labels["namespace"] })
}

// SilencesForNamespace keeps the silences confined to one namespace: those with
// an exact namespace="<ns>" matcher.
func SilencesForNamespace(ns string, all []AlertSilence) []AlertSilence {
	return filterNS(ns, all, func(s AlertSilence) string {
		for _, m := range s.Matchers {
			if m.Name == "namespace" && !m.IsRegex && (m.IsEqual == nil || *m.IsEqual) {
				return m.Value
			}
		}
		return ""
	})
}

// ForNamespace keeps one namespace's identity planes, Keycloaks and databases.
// The bootstrap secret pointer and the OIDC hints are dropped when they come
// from elsewhere.
func (h HavenIdentitySummary) ForNamespace(ns string) HavenIdentitySummary {
	if everyNamespace(ns) {
		return h
	}
	h.Planes = filterNS(ns, h.Planes, func(p IdentityPlane) string { return p.Namespace })
	h.Keycloaks = filterNS(ns, h.Keycloaks, func(k HavenKeycloak) string { return k.Namespace })
	h.Databases = filterNS(ns, h.Databases, func(d HavenDatabase) string { return d.Namespace })
	if h.Admin != nil && h.Admin.Namespace != ns {
		h.Admin = nil
	}
	var kcReady, dbReady bool
	for _, k := range h.Keycloaks {
		kcReady = kcReady || k.Ready
	}
	for _, d := range h.Databases {
		dbReady = dbReady || d.Ready
	}
	h.Ready = kcReady && dbReady
	if len(h.Keycloaks) == 0 {
		h.OIDC = HavenOIDCHints{ClientID: h.OIDC.ClientID}
	}
	if len(h.Planes)+len(h.Keycloaks)+len(h.Databases) == 0 {
		h.Message = "No Haven resources in this namespace"
	}
	return h
}

// AgentRunReach reports what approving a run would act on: the namespaces its
// actions target, and whether any action is cluster-scoped.
func AgentRunReach(run AgentRun) (namespaces []string, clusterScoped bool) {
	namespaces = []string{run.Namespace}
	if run.Target != nil && run.Target.Namespace != "" {
		namespaces = append(namespaces, run.Target.Namespace)
	}
	if run.Plan == nil {
		return namespaces, false
	}
	for _, a := range run.Plan.Actions {
		switch a.Type {
		case AgentActionNoop:
			continue
		case AgentActionCordonNode, AgentActionUncordonNode:
			clusterScoped = true
		}
		ns, _, _ := resolveAgentTarget(run, a)
		namespaces = append(namespaces, ns, paramOr(a, "namespace", ns))
	}
	return namespaces, clusterScoped
}
