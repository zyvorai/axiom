package platform

import (
	"context"
	"fmt"
)

// CloudSample is the demo provider's input for the Cloud view: a hybrid cluster that spans AWS,
// Google Cloud, Azure and a self-managed k3s site, with node pools, spot capacity, zonal volumes,
// one workload that sits in a single zone and two volume zone hints. It is independent of the
// demo's four-node Nodes page (a real cluster shows the same nodes in both) and the view marks it
// as a sample.
func (d *DemoProvider) CloudSample(ctx context.Context) (CloudInput, bool, error) {
	var in CloudInput
	add := func(name, providerID, region, zone, itype string, extra map[string]string) {
		labels := map[string]string{"kubernetes.io/hostname": name}
		if region != "" {
			labels["topology.kubernetes.io/region"] = region
		}
		if zone != "" {
			labels["topology.kubernetes.io/zone"] = zone
		}
		if itype != "" {
			labels["node.kubernetes.io/instance-type"] = itype
		}
		for k, v := range extra {
			labels[k] = v
		}
		in.Nodes = append(in.Nodes, Node{Name: name, Status: "Ready", Role: "agent", ProviderID: providerID, Labels: labels})
	}
	for i, z := range []string{"a", "b", "c", "a"} {
		add(fmt.Sprintf("ip-10-0-%d-%d.eu-west-1.compute.internal", i+1, 11+i), fmt.Sprintf("aws:///eu-west-1%s/i-0a1b2c3d4e5f%04d", z, i), "eu-west-1", "eu-west-1"+z, "m6i.xlarge",
			map[string]string{"eks.amazonaws.com/nodegroup": "general", "eks.amazonaws.com/capacityType": "ON_DEMAND"})
	}
	for i, z := range []string{"a", "a", "b"} {
		add(fmt.Sprintf("ip-10-0-%d-%d.eu-west-1.compute.internal", 20+i, 40+i), fmt.Sprintf("aws:///eu-west-1%s/i-0f9e8d7c6b5a%04d", z, i), "eu-west-1", "eu-west-1"+z, "c6i.2xlarge",
			map[string]string{"karpenter.sh/nodepool": "burst", "karpenter.sh/capacity-type": "spot"})
	}
	for i, z := range []string{"b", "c", "d"} {
		add(fmt.Sprintf("gke-zyvor-apps-%d", i+1), fmt.Sprintf("gce://zyvor-prod/europe-west1-%s/gke-zyvor-apps-%d", z, i+1), "europe-west1", "europe-west1-"+z, "e2-standard-4",
			map[string]string{"cloud.google.com/gke-nodepool": "apps"})
	}
	for i := 0; i < 2; i++ {
		add(fmt.Sprintf("gke-zyvor-batch-%d", i+1), fmt.Sprintf("gce://zyvor-prod/europe-west1-b/gke-zyvor-batch-%d", i+1), "europe-west1", "europe-west1-b", "n2-standard-8",
			map[string]string{"cloud.google.com/gke-nodepool": "batch", "cloud.google.com/gke-spot": "true"})
	}
	// AKS only labels spot pools with a priority, so the regular pool's capacity stays "unknown".
	for i, z := range []string{"1", "2", "3"} {
		add(fmt.Sprintf("aks-userpool-31204512-vmss00000%d", i), fmt.Sprintf("azure:///subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/mc_zyvor_westeurope/providers/Microsoft.Compute/virtualMachineScaleSets/aks-userpool-31204512-vmss/virtualMachines/%d", i),
			"westeurope", "westeurope-"+z, "Standard_D4s_v5", map[string]string{"kubernetes.azure.com/agentpool": "userpool"})
	}
	for _, n := range []string{"axiom-01", "axiom-02", "axiom-03"} {
		add(n, "k3s://"+n, "", "", "k3s", map[string]string{"node-role.kubernetes.io/control-plane": "true"})
	}
	add("gpu-01", "k3s://gpu-01", "", "", "k3s", nil)

	// first node of a pool in a zone
	pick := func(labelKey, pool, zone string) string {
		for _, nd := range in.Nodes {
			if nd.Labels[labelKey] == pool && (zone == "" || nd.Labels["topology.kubernetes.io/zone"] == zone) {
				return nd.Name
			}
		}
		return ""
	}
	eks := func(z string) string { return pick("eks.amazonaws.com/nodegroup", "general", "eu-west-1"+z) }
	gke := func(z string) string { return pick("cloud.google.com/gke-nodepool", "apps", "europe-west1-"+z) }
	aks := func(z string) string { return pick("kubernetes.azure.com/agentpool", "userpool", "westeurope-"+z) }
	type wl struct {
		ns, name, kind string
		nodes          []string
		claims         []string
	}
	wls := []wl{
		{"payments", "payments-api", "Deployment", []string{eks("a"), eks("b"), eks("c"), eks("a"), eks("b"), eks("c")}, nil},
		{"commerce", "checkout", "Deployment", []string{eks("a"), eks("b"), eks("c"), aks("1"), aks("2"), aks("3")}, nil},
		{"data", "redis", "StatefulSet", []string{eks("a"), eks("b"), eks("c")}, []string{"redis-data-0", "redis-data-1", "redis-data-2"}},
		{"search", "search-indexer", "StatefulSet", []string{eks("b"), eks("b"), eks("b")}, []string{"index-0", "index-1", "index-2"}},
		{"reports", "report-worker", "Deployment", []string{gke("b"), gke("b"), gke("b"), gke("b")}, nil},
		{"analytics", "analytics", "StatefulSet", []string{gke("b"), gke("c")}, []string{"analytics-0", "analytics-1"}},
		{"web", "web-gateway", "Deployment", []string{aks("1"), aks("2"), aks("3")}, []string{"", "cache", ""}},
		{"observability", "log-shipper", "DaemonSet", []string{eks("a"), gke("b"), aks("1"), "axiom-01"}, nil},
	}
	for _, w := range wls {
		n := int32(len(w.nodes))
		in.Workloads = append(in.Workloads, Workload{Namespace: w.ns, Name: w.name, Kind: w.kind, Desired: n, Ready: n, Available: n, Status: "Healthy"})
		for i, nd := range w.nodes {
			p := Pod{Namespace: w.ns, Name: fmt.Sprintf("%s-%d", w.name, i), Node: nd, Status: "Running", WorkloadID: w.name}
			if i < len(w.claims) && w.claims[i] != "" {
				p.PVCs = []string{w.claims[i]}
			}
			in.Pods = append(in.Pods, p)
		}
	}
	in.StorageClasses = []StorageClassSummary{
		{Name: "gp3", Provisioner: "ebs.csi.aws.com", ReclaimPolicy: "Delete", VolumeBindingMode: "WaitForFirstConsumer", IsDefault: true},
		{Name: "efs-shared", Provisioner: "efs.csi.aws.com", ReclaimPolicy: "Retain", VolumeBindingMode: "Immediate"},
		{Name: "standard-rwo", Provisioner: "pd.csi.storage.gke.io", ReclaimPolicy: "Delete", VolumeBindingMode: "WaitForFirstConsumer"},
		{Name: "managed-csi", Provisioner: "disk.csi.azure.com", ReclaimPolicy: "Delete", VolumeBindingMode: "WaitForFirstConsumer"},
		{Name: "zyvor-rbd-prod", Provisioner: "rbd.csi.ceph.com", ReclaimPolicy: "Delete", VolumeBindingMode: "Immediate"},
	}
	pv := func(name, claim, class, driver, zone string) PersistentVolumeSummary {
		return PersistentVolumeSummary{Name: name, Capacity: "50Gi", AccessModes: "ReadWriteOnce", ReclaimPolicy: "Delete", Status: "Bound", Claim: claim, StorageClass: class, Driver: driver, Zone: zone}
	}
	in.Volumes = []PersistentVolumeSummary{
		pv("pvc-redis-0", "data/redis-data-0", "gp3", "ebs.csi.aws.com", "eu-west-1a"),
		pv("pvc-redis-1", "data/redis-data-1", "gp3", "ebs.csi.aws.com", "eu-west-1b"),
		pv("pvc-redis-2", "data/redis-data-2", "gp3", "ebs.csi.aws.com", "eu-west-1c"),
		pv("pvc-index-0", "search/index-0", "gp3", "ebs.csi.aws.com", "eu-west-1b"),
		pv("pvc-index-1", "search/index-1", "gp3", "ebs.csi.aws.com", "eu-west-1b"),
		pv("pvc-index-2", "search/index-2", "gp3", "ebs.csi.aws.com", "eu-west-1b"),
		// analytics-0 runs in europe-west1-b but its disk is in -c; analytics-1 is in -c too
		pv("pvc-analytics-0", "analytics/analytics-0", "standard-rwo", "pd.csi.storage.gke.io", "europe-west1-c"),
		pv("pvc-analytics-1", "analytics/analytics-1", "standard-rwo", "pd.csi.storage.gke.io", "europe-west1-c"),
		// a retained volume from a zone this cluster has no nodes in any more
		pv("pvc-legacy-ledger", "payments/ledger-archive", "gp3", "ebs.csi.aws.com", "eu-west-1d"),
		pv("pvc-shared-media", "web/media", "efs-shared", "efs.csi.aws.com", ""),
		pv("pvc-azure-cache", "web/cache", "managed-csi", "disk.csi.azure.com", "westeurope-2"),
		pv("pvc-edge-1", "default/edge-api-data", "zyvor-rbd-prod", "rbd.csi.ceph.com", ""),
	}
	return in, true, nil
}
