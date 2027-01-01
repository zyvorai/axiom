package platform

import (
	"fmt"
	"strings"
)

// ForNamespace narrows the report to one namespace's GPU pods, quotas and waste
// hints. "" and "all" return it unchanged. Nodes, operator state, DRA totals and
// metrics are cluster-level and stay.
func (rep AcceleratorsReport) ForNamespace(ns string) AcceleratorsReport {
	if ns == "" || strings.EqualFold(ns, "all") {
		return rep
	}
	allPods := len(rep.Pods)
	pods := []AcceleratorPod{}
	for _, p := range rep.Pods {
		if p.Namespace == ns {
			pods = append(pods, p)
		}
	}
	var quotas []AcceleratorQuota
	for _, q := range rep.Quotas {
		if q.Namespace == ns {
			quotas = append(quotas, q)
		}
	}
	var waste []AcceleratorWaste
	for _, w := range rep.Waste {
		if w.Namespace == ns {
			waste = append(waste, w)
		}
	}
	counts := map[string]int{}
	for k, v := range rep.Counts {
		counts[k] = v
	}
	counts["pods"] = len(pods)
	rep.Summary = strings.Replace(rep.Summary, fmt.Sprintf("%d GPU pod(s)", allPods), fmt.Sprintf("%d GPU pod(s)", len(pods)), 1)
	rep.Pods, rep.Quotas, rep.Waste, rep.Counts = pods, quotas, waste, counts
	return rep
}

// ForNamespace narrows the inventory to one namespace's ResourceClaims and
// templates. "" and "all" return it unchanged. Cluster-scoped objects
// (DeviceClass, ResourceSlice) stay.
func (inv DRAInventory) ForNamespace(ns string) DRAInventory {
	if ns == "" || strings.EqualFold(ns, "all") {
		return inv
	}
	objects := []DRAObject{}
	counts := map[string]int{}
	for _, o := range inv.Objects {
		if o.Namespace == "" || o.Namespace == ns {
			objects = append(objects, o)
			counts[o.Kind]++
		}
	}
	inv.Objects, inv.Counts = objects, counts
	return inv
}
