package platform

import (
	"context"
	"reflect"
	"testing"
)

func TestDeriveCloudNode(t *testing.T) {
	cases := []struct {
		name string
		in   Node
		want CloudNode
	}{
		{"eks on-demand", Node{Name: "n", Status: "Ready", ProviderID: "aws:///eu-west-1a/i-0abc", Labels: map[string]string{
			"topology.kubernetes.io/region": "eu-west-1", "topology.kubernetes.io/zone": "eu-west-1a", "node.kubernetes.io/instance-type": "m6i.xlarge",
			"eks.amazonaws.com/nodegroup": "general", "eks.amazonaws.com/capacityType": "ON_DEMAND"}},
			CloudNode{Name: "n", Provider: "aws", ProviderSource: "providerID", Region: "eu-west-1", Zone: "eu-west-1a", InstanceType: "m6i.xlarge",
				Pool: "general", PoolLabel: "eks.amazonaws.com/nodegroup", Capacity: CapacityOnDemand, Ready: true}},
		{"eks spot", Node{Name: "n", Status: "Ready", ProviderID: "aws:///us-east-1b/i-1", Labels: map[string]string{"eks.amazonaws.com/nodegroup": "spot", "eks.amazonaws.com/capacityType": "SPOT"}},
			CloudNode{Name: "n", Provider: "aws", ProviderSource: "providerID", Pool: "spot", PoolLabel: "eks.amazonaws.com/nodegroup", Capacity: CapacitySpot, Ready: true}},
		{"karpenter spot", Node{Name: "n", Status: "Ready", ProviderID: "aws:///eu-west-1b/i-2", Labels: map[string]string{"karpenter.sh/nodepool": "burst", "karpenter.sh/capacity-type": "spot"}},
			CloudNode{Name: "n", Provider: "aws", ProviderSource: "providerID", Pool: "burst", PoolLabel: "karpenter.sh/nodepool", Capacity: CapacitySpot, Ready: true}},
		{"karpenter legacy provisioner", Node{Name: "n", Status: "Ready", ProviderID: "aws:///eu-west-1b/i-3", Labels: map[string]string{"karpenter.sh/provisioner-name": "default", "karpenter.sh/capacity-type": "on-demand"}},
			CloudNode{Name: "n", Provider: "aws", ProviderSource: "providerID", Pool: "default", PoolLabel: "karpenter.sh/provisioner-name", Capacity: CapacityOnDemand, Ready: true}},
		{"gke spot", Node{Name: "n", Status: "Ready", ProviderID: "gce://proj/europe-west1-b/gke-1", Labels: map[string]string{
			"topology.kubernetes.io/zone": "europe-west1-b", "cloud.google.com/gke-nodepool": "batch", "cloud.google.com/gke-spot": "true"}},
			CloudNode{Name: "n", Provider: "gcp", ProviderSource: "providerID", Zone: "europe-west1-b", Pool: "batch", PoolLabel: "cloud.google.com/gke-nodepool", Capacity: CapacitySpot, Ready: true}},
		{"gke preemptible", Node{Name: "n", Status: "Ready", ProviderID: "gce://proj/z/n", Labels: map[string]string{"cloud.google.com/gke-preemptible": "true"}},
			CloudNode{Name: "n", Provider: "gcp", ProviderSource: "providerID", Capacity: CapacitySpot, Ready: true}},
		{"gke regular has no capacity label", Node{Name: "n", Status: "Ready", ProviderID: "gce://proj/z/n", Labels: map[string]string{"cloud.google.com/gke-nodepool": "apps"}},
			CloudNode{Name: "n", Provider: "gcp", ProviderSource: "providerID", Pool: "apps", PoolLabel: "cloud.google.com/gke-nodepool", Capacity: CapacityUnknown, Ready: true}},
		{"aks spot", Node{Name: "n", Status: "Ready", ProviderID: "azure:///subscriptions/s/resourceGroups/rg/providers/Microsoft.Compute/virtualMachineScaleSets/v/virtualMachines/0",
			Labels: map[string]string{"kubernetes.azure.com/agentpool": "spot1", "kubernetes.azure.com/scalesetpriority": "spot"}},
			CloudNode{Name: "n", Provider: "azure", ProviderSource: "providerID", Pool: "spot1", PoolLabel: "kubernetes.azure.com/agentpool", Capacity: CapacitySpot, Ready: true}},
		{"aks plain agentpool label", Node{Name: "n", Status: "NotReady", ProviderID: "azure:///x", Labels: map[string]string{"agentpool": "nodepool1", "kubernetes.azure.com/scalesetpriority": "regular"}},
			CloudNode{Name: "n", Provider: "azure", ProviderSource: "providerID", Pool: "nodepool1", PoolLabel: "agentpool", Capacity: CapacityOnDemand}},
		{"openstack", Node{Name: "n", Status: "Ready", ProviderID: "openstack:///1234"}, CloudNode{Name: "n", Provider: "openstack", ProviderSource: "providerID", Capacity: CapacityUnknown, Ready: true}},
		{"vsphere", Node{Name: "n", Status: "Ready", ProviderID: "vsphere://4237"}, CloudNode{Name: "n", Provider: "vsphere", ProviderSource: "providerID", Capacity: CapacityUnknown, Ready: true}},
		{"hetzner", Node{Name: "n", Status: "Ready", ProviderID: "hcloud://42"}, CloudNode{Name: "n", Provider: "hetzner", ProviderSource: "providerID", Capacity: CapacityUnknown, Ready: true}},
		{"digitalocean pool", Node{Name: "n", Status: "Ready", ProviderID: "digitalocean://9", Labels: map[string]string{"doks.digitalocean.com/node-pool": "pool-a"}},
			CloudNode{Name: "n", Provider: "digitalocean", ProviderSource: "providerID", Pool: "pool-a", PoolLabel: "doks.digitalocean.com/node-pool", Capacity: CapacityUnknown, Ready: true}},
		{"k3s ignores its own instance type", Node{Name: "n", Status: "Ready", ProviderID: "k3s://n", Labels: map[string]string{"node.kubernetes.io/instance-type": "k3s"}},
			CloudNode{Name: "n", Provider: CloudOnPrem, ProviderSource: "providerID", Ready: true}},
		{"kind", Node{Name: "n", Status: "Ready", ProviderID: "kind://docker/kind/n"}, CloudNode{Name: "n", Provider: CloudOnPrem, ProviderSource: "providerID", Ready: true}},
		{"nothing at all", Node{Name: "n", Status: "Ready"}, CloudNode{Name: "n", Provider: CloudUnknown, Ready: true}},
		{"provider from labels when providerID is empty", Node{Name: "n", Status: "Ready", Labels: map[string]string{"eks.amazonaws.com/nodegroup": "ng"}},
			CloudNode{Name: "n", Provider: "aws", ProviderSource: "labels", Pool: "ng", PoolLabel: "eks.amazonaws.com/nodegroup", Capacity: CapacityUnknown, Ready: true}},
		{"a provider this build does not know is shown as written", Node{Name: "n", Status: "Ready", ProviderID: "foocloud://x/1"},
			CloudNode{Name: "n", Provider: "foocloud", ProviderSource: "providerID", Capacity: CapacityUnknown, Ready: true}},
		{"legacy failure-domain and beta instance-type labels", Node{Name: "n", Status: "Ready", ProviderID: "aws:///z/i", Labels: map[string]string{
			"failure-domain.beta.kubernetes.io/region": "us-west-2", "failure-domain.beta.kubernetes.io/zone": "us-west-2c", "beta.kubernetes.io/instance-type": "t3.large"}},
			CloudNode{Name: "n", Provider: "aws", ProviderSource: "providerID", Region: "us-west-2", Zone: "us-west-2c", InstanceType: "t3.large", Capacity: CapacityUnknown, Ready: true}},
		{"lifecycle label (older node groups)", Node{Name: "n", Status: "Ready", ProviderID: "aws:///z/i", Labels: map[string]string{"node.kubernetes.io/lifecycle": "spot"}},
			CloudNode{Name: "n", Provider: "aws", ProviderSource: "providerID", Capacity: CapacitySpot, Ready: true}},
		{"cordoned node is not Ready", Node{Name: "n", Status: "SchedulingDisabled", ProviderID: "gce://p/z/n"}, CloudNode{Name: "n", Provider: "gcp", ProviderSource: "providerID", Capacity: CapacityUnknown}},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			if got := DeriveCloudNode(c.in); !reflect.DeepEqual(got, c.want) {
				t.Fatalf("got  %+v\nwant %+v", got, c.want)
			}
		})
	}
}

func TestVolumeDriverProvider(t *testing.T) {
	for driver, want := range map[string]string{
		"ebs.csi.aws.com": "aws", "efs.csi.aws.com": "aws", "kubernetes.io/aws-ebs": "aws",
		"pd.csi.storage.gke.io": "gcp", "filestore.csi.storage.gke.io": "gcp", "kubernetes.io/gce-pd": "gcp",
		"disk.csi.azure.com": "azure", "file.csi.azure.com": "azure", "kubernetes.io/azure-disk": "azure",
		"cinder.csi.openstack.org": "openstack", "csi.vsphere.vmware.com": "vsphere", "dobs.csi.digitalocean.com": "digitalocean",
		"csi.hetzner.cloud": "hetzner", "linodebs.csi.linode.com": "linode", "blockvolume.csi.oraclecloud.com": "oracle",
		"rbd.csi.ceph.com": "selfmanaged", "rancher.io/local-path": "selfmanaged", "driver.longhorn.io": "selfmanaged", "nfs.csi.k8s.io": "selfmanaged",
		"some.vendor.example": "other", "": "other",
	} {
		if got := volumeDriverProvider(driver); got != want {
			t.Errorf("%q: got %q want %q", driver, got, want)
		}
	}
}

// node builds a cloud node with the standard topology labels.
func cnode(name, providerID, zone string, extra map[string]string) Node {
	l := map[string]string{}
	if zone != "" {
		l["topology.kubernetes.io/zone"] = zone
		l["topology.kubernetes.io/region"] = zone[:len(zone)-1]
	}
	for k, v := range extra {
		l[k] = v
	}
	return Node{Name: name, Status: "Ready", ProviderID: providerID, Labels: l}
}

func pods(ns, workload string, nodes ...string) []Pod {
	var out []Pod
	for i, n := range nodes {
		out = append(out, Pod{Namespace: ns, Name: workload + "-" + string(rune('a'+i)), Node: n, Status: "Running", WorkloadID: workload})
	}
	return out
}

func TestBuildCloudViewNoNodes(t *testing.T) {
	v := BuildCloudView(CloudInput{})
	if v.Available || v.Note != "no-nodes" || v.Providers == nil || v.SingleZone == nil || v.VolumeHints == nil {
		t.Fatalf("%+v", v)
	}
}

func TestBuildCloudViewWithoutCloudMetadata(t *testing.T) {
	v := BuildCloudView(CloudInput{Nodes: []Node{
		{Name: "a", Status: "Ready", ProviderID: "k3s://a", Labels: map[string]string{"node.kubernetes.io/instance-type": "k3s"}},
		{Name: "b", Status: "Ready"},
	}})
	if v.Available {
		t.Fatal("a cluster with no cloud metadata must not be reported as available")
	}
	if v.Note != "no-cloud-metadata" {
		t.Fatalf("note: %q", v.Note)
	}
	if v.Capacity.CloudNodes != 0 || v.Capacity.SpotPercent != 0 {
		t.Fatalf("capacity: %+v", v.Capacity)
	}
	if v.Coverage.Nodes != 2 || v.Coverage.ProviderID != 1 || v.Coverage.Zone != 0 || v.Coverage.InstanceType != 0 {
		t.Fatalf("coverage: %+v", v.Coverage)
	}
	if len(v.Providers) != 2 || v.Providers[0].ID == v.Providers[1].ID {
		t.Fatalf("providers: %+v", v.Providers)
	}
	if len(v.SingleZone) != 0 {
		t.Fatalf("no zones, so nothing can be single-zone: %+v", v.SingleZone)
	}
}

func TestBuildCloudViewSingleZoneFindings(t *testing.T) {
	az := func(n, z string) Node { return cnode(n, "aws:///"+z+"/i-"+n, z, nil) }
	nodes := []Node{az("n1", "eu-west-1a"), az("n2", "eu-west-1a"), az("n3", "eu-west-1b"), {Name: "bare", Status: "Ready", ProviderID: "aws:///x/i-bare"}}
	wl := func(name, kind string) Workload {
		return Workload{Namespace: "app", Name: name, Kind: kind, Desired: 3}
	}
	var ps []Pod
	ps = append(ps, pods("app", "stuck", "n1", "n2", "n1")...)                                                      // all in eu-west-1a
	ps = append(ps, pods("app", "spread", "n1", "n3")...)                                                           // two zones
	ps = append(ps, pods("app", "solo", "n1")...)                                                                   // one replica: nothing to spread
	ps = append(ps, pods("app", "unzoned", "n1", "bare")...)                                                        // a replica on a node with no zone label
	ps = append(ps, pods("app", "agent", "n1", "n2")...)                                                            // DaemonSet
	ps = append(ps, pods("app", "unlisted", "n1", "n2")...)                                                         // pods of something that is not a workload
	ps = append(ps, Pod{Namespace: "app", Name: "stuck-old", Node: "n3", Status: "Succeeded", WorkloadID: "stuck"}) // finished pods do not count
	v := BuildCloudView(CloudInput{Nodes: nodes, Pods: ps, Workloads: []Workload{
		wl("stuck", "Deployment"), wl("spread", "Deployment"), wl("solo", "Deployment"), wl("unzoned", "Deployment"), wl("agent", "DaemonSet"),
	}})
	if v.ZoneCount != 2 {
		t.Fatalf("zone count %d", v.ZoneCount)
	}
	if len(v.SingleZone) != 1 {
		t.Fatalf("single zone: %+v", v.SingleZone)
	}
	s := v.SingleZone[0]
	if s.Name != "stuck" || s.Replicas != 3 || s.Zone != "eu-west-1a" || s.Provider != "aws" || s.Region != "eu-west-1" || s.PinnedByVolume {
		t.Fatalf("%+v", s)
	}
}

func TestBuildCloudViewNeedsTwoZones(t *testing.T) {
	nodes := []Node{cnode("n1", "aws:///a/i-1", "eu-west-1a", nil), cnode("n2", "aws:///a/i-2", "eu-west-1a", nil)}
	v := BuildCloudView(CloudInput{Nodes: nodes, Pods: pods("app", "web", "n1", "n2"), Workloads: []Workload{{Namespace: "app", Name: "web", Kind: "Deployment", Desired: 2}}})
	if len(v.SingleZone) != 0 {
		t.Fatalf("a one-zone cluster has nowhere else to spread to: %+v", v.SingleZone)
	}
}

func TestBuildCloudViewNotReadyZoneDoesNotCount(t *testing.T) {
	down := cnode("n3", "aws:///b/i-3", "eu-west-1b", nil)
	down.Status = "NotReady"
	nodes := []Node{cnode("n1", "aws:///a/i-1", "eu-west-1a", nil), cnode("n2", "aws:///a/i-2", "eu-west-1a", nil), down}
	v := BuildCloudView(CloudInput{Nodes: nodes, Pods: pods("app", "web", "n1", "n2"), Workloads: []Workload{{Namespace: "app", Name: "web", Kind: "Deployment", Desired: 2}}})
	if v.ZoneCount != 1 || len(v.SingleZone) != 0 {
		t.Fatalf("zones %d, single %+v", v.ZoneCount, v.SingleZone)
	}
}

func TestBuildCloudViewVolumes(t *testing.T) {
	nodes := []Node{cnode("a1", "gce://p/europe-west1-b/a1", "europe-west1-b", nil), cnode("a2", "gce://p/europe-west1-c/a2", "europe-west1-c", nil)}
	ps := pods("db", "pg", "a1", "a1")
	ps[0].PVCs, ps[1].PVCs = []string{"data-0"}, []string{"data-1"}
	ps = append(ps, Pod{Namespace: "db", Name: "reg", Node: "a1", Status: "Running", WorkloadID: "reg", PVCs: []string{"regional"}})
	vols := []PersistentVolumeSummary{
		{Name: "pv0", Claim: "db/data-0", Status: "Bound", StorageClass: "ssd", Driver: "pd.csi.storage.gke.io", Zone: "europe-west1-c"}, // pod is in -b
		{Name: "pv1", Claim: "db/data-1", Status: "Bound", StorageClass: "ssd", Driver: "pd.csi.storage.gke.io", Zone: "europe-west1-b"}, // matches
		{Name: "pv2", Claim: "db/old", Status: "Bound", StorageClass: "ssd", Driver: "pd.csi.storage.gke.io", Zone: "europe-west1-d"},    // no node there
		{Name: "pv3", Claim: "db/regional", Status: "Bound", StorageClass: "ssd", Driver: "pd.csi.storage.gke.io", Zone: "europe-west1-b,europe-west1-c"},
		{Name: "pv4", Claim: "db/free", Status: "Available", StorageClass: "ssd", Zone: "europe-west1-d"}, // not bound: no hint; driver from the class
		{Name: "pv5", Claim: "db/nfs", Status: "Bound", StorageClass: "nfs", Driver: "nfs.csi.k8s.io"},
	}
	scs := []StorageClassSummary{{Name: "ssd", Provisioner: "pd.csi.storage.gke.io"}, {Name: "nfs", Provisioner: "nfs.csi.k8s.io"}, {Name: "static", Provisioner: "kubernetes.io/no-provisioner"}}
	v := BuildCloudView(CloudInput{Nodes: nodes, Pods: ps, Volumes: vols, StorageClasses: scs,
		Workloads: []Workload{{Namespace: "db", Name: "pg", Kind: "StatefulSet", Desired: 2}}})
	if len(v.VolumeHints) != 2 {
		t.Fatalf("hints: %+v", v.VolumeHints)
	}
	if h := v.VolumeHints[0]; h.Kind != "zone-mismatch" || h.Volume != "pv0" || !reflect.DeepEqual(h.Pods, []string{"db/pg-a (europe-west1-b)"}) {
		t.Fatalf("mismatch: %+v", h)
	}
	if h := v.VolumeHints[1]; h.Kind != "zone-without-nodes" || h.Volume != "pv2" || h.VolumeZone != "europe-west1-d" {
		t.Fatalf("no nodes: %+v", h)
	}
	if len(v.Storage) != 2 || v.Storage[0].Driver != "pd.csi.storage.gke.io" || v.Storage[0].Provider != "gcp" || v.Storage[0].Volumes != 5 ||
		!reflect.DeepEqual(v.Storage[0].Zones, []string{"europe-west1-b", "europe-west1-c", "europe-west1-d"}) ||
		v.Storage[1].Provider != "selfmanaged" {
		t.Fatalf("storage: %+v", v.Storage)
	}
	// a pod whose zone-pinned volume is the reason it sits in one zone
	if len(v.SingleZone) != 1 || v.SingleZone[0].Name != "pg" || !v.SingleZone[0].PinnedByVolume {
		t.Fatalf("pg pins its volume to one zone: %+v", v.SingleZone)
	}
}

func TestBuildCloudViewMixedCluster(t *testing.T) {
	in, ok, err := (&DemoProvider{}).CloudSample(context.Background())
	if err != nil || !ok {
		t.Fatalf("sample: %v %v", ok, err)
	}
	v := BuildCloudView(in)
	if !v.Available {
		t.Fatal("not available")
	}
	ids := map[string]CloudProvider{}
	for _, p := range v.Providers {
		ids[p.ID] = p
	}
	for _, id := range []string{"aws", "gcp", "azure", CloudOnPrem} {
		if ids[id].Nodes == 0 {
			t.Errorf("no %s nodes in the sample", id)
		}
	}
	if ids["aws"].Regions != 1 || ids["aws"].Zones != 3 || ids["gcp"].Zones != 3 || ids["azure"].Zones != 3 || ids[CloudOnPrem].Zones != 0 {
		t.Errorf("providers: %+v", v.Providers)
	}
	for _, p := range v.Providers {
		if p.Inferred {
			t.Errorf("%s: its nodes carry a providerID", p.ID)
		}
	}
	// spot: 3 Karpenter + 2 GKE of 16 cloud nodes (4 EKS + 3 Karpenter + 3 GKE apps + 2 GKE batch + 3 AKS = 15)
	c := v.Capacity
	if c.CloudNodes != 15 || c.Spot != 5 || c.OnDemand != 4 || c.Unlabelled != 6 || c.SpotPercent != 33.3 {
		t.Errorf("capacity: %+v", c)
	}
	var names []string
	for _, p := range v.Pools {
		names = append(names, p.Provider+"/"+p.Name)
	}
	want := []string{"aws/burst", "aws/general", "azure/userpool", "gcp/apps", "gcp/batch", "onprem/"}
	if !reflect.DeepEqual(names, want) {
		t.Errorf("pools: %v", names)
	}
	if got := []string{v.SingleZone[0].Name, v.SingleZone[1].Name}; len(v.SingleZone) != 2 || got[0] != "report-worker" || got[1] != "search-indexer" {
		t.Errorf("single zone (fixable first): %+v", v.SingleZone)
	}
	if len(v.VolumeHints) != 2 || v.VolumeHints[0].Volume != "pvc-analytics-0" || v.VolumeHints[1].Volume != "pvc-legacy-ledger" {
		t.Errorf("hints: %+v", v.VolumeHints)
	}
	if v.InstanceTypes[0].Name != "m6i.xlarge" || v.InstanceTypes[0].Count != 4 {
		t.Errorf("instance types: %+v", v.InstanceTypes)
	}
	if v.Coverage.Nodes != 19 || v.Coverage.Zone != 15 || v.Coverage.Pool != 15 {
		t.Errorf("coverage: %+v", v.Coverage)
	}
}

func TestGetCloudDemoIsASample(t *testing.T) {
	sp := NewSwitchableProvider()
	sp.Register("demo", "Demo", NewDemoProvider(), "")
	v, err := GetCloud(context.Background(), sp)
	if err != nil || !v.Sample || !v.Available || len(v.Providers) < 4 {
		t.Fatalf("%v %+v", err, v)
	}
}

// The demo server registers wrapped providers (cluster label, simulated outage); the sample must
// still be found through them, which is the path every demo request takes.
func TestGetCloudDemoSampleThroughWrappedDemoClusters(t *testing.T) {
	v, err := GetCloud(context.Background(), NewDemoSwitchableProvider())
	if err != nil || !v.Sample || len(v.Providers) < 4 {
		t.Fatalf("%v %+v", err, v)
	}
}

// A provider that is not the demo is read through its list methods and is not a sample.
type nodesOnly struct {
	Provider
	nodes []Node
}

func (n nodesOnly) ListNodes(context.Context) ([]Node, error) { return n.nodes, nil }
func (n nodesOnly) ListPods(context.Context, string) ([]Pod, error) {
	return nil, context.DeadlineExceeded // a missing permission leaves the rest empty, not an error
}
func (n nodesOnly) ListWorkloads(context.Context, string) ([]Workload, error) { return nil, nil }
func (n nodesOnly) ListPersistentVolumes(context.Context) ([]PersistentVolumeSummary, error) {
	return nil, nil
}
func (n nodesOnly) ListStorageClasses(context.Context) ([]StorageClassSummary, error) {
	return nil, nil
}

func TestGetCloudReadsRealNodes(t *testing.T) {
	v, err := GetCloud(context.Background(), nodesOnly{nodes: []Node{cnode("n1", "gce://p/europe-west1-b/n1", "europe-west1-b", nil)}})
	if err != nil || v.Sample || !v.Available || len(v.Providers) != 1 || v.Providers[0].ID != "gcp" {
		t.Fatalf("%v %+v", err, v)
	}
}
