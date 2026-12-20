package platform

import (
	"context"
	"sort"
	"strings"
)

// The Cloud view is derived only from what Kubernetes already tells us about nodes, volumes and
// pods: spec.providerID, the well-known topology and instance-type labels, common node-pool and
// capacity-type labels, and the provisioner of each StorageClass / PersistentVolume. It makes no
// cloud API call, needs no credential and says nothing about price. Where a label is absent the
// field stays empty and the view reports the coverage instead of guessing.

// Provider ids used in CloudView. "onprem" is a node whose provider ID names a self-managed
// runtime (k3s://, kind://, ...); "unknown" is a node with no provider ID and no cloud labels.
const (
	CloudOnPrem  = "onprem"
	CloudUnknown = "unknown"
)

// Capacity classes of a node.
const (
	CapacitySpot     = "spot"
	CapacityOnDemand = "on-demand"
	CapacityUnknown  = "unknown"
)

// providerIDSchemes maps the scheme of spec.providerID to a provider id.
var providerIDSchemes = map[string]string{
	"aws": "aws", "gce": "gcp", "azure": "azure", "openstack": "openstack", "vsphere": "vsphere",
	"digitalocean": "digitalocean", "hcloud": "hetzner", "linode": "linode", "oci": "oracle",
	"ibm": "ibm", "ibmcloud": "ibm", "scaleway": "scaleway", "yandex": "yandex", "cloudstack": "cloudstack",
	"k3s": CloudOnPrem, "kind": CloudOnPrem, "kubevirt": CloudOnPrem, "metal3": CloudOnPrem,
	"baremetalhost": CloudOnPrem, "talos": CloudOnPrem, "minikube": CloudOnPrem, "rke2": CloudOnPrem,
}

// CloudProviderLabels are display names of the provider ids above.
var CloudProviderLabels = map[string]string{
	"aws": "AWS", "gcp": "Google Cloud", "azure": "Azure", "openstack": "OpenStack", "vsphere": "vSphere",
	"digitalocean": "DigitalOcean", "hetzner": "Hetzner", "linode": "Linode", "oracle": "Oracle Cloud",
	"ibm": "IBM Cloud", "scaleway": "Scaleway", "yandex": "Yandex Cloud", "cloudstack": "CloudStack",
	CloudOnPrem: "Self-managed", CloudUnknown: "No provider ID",
}

// Labels whose mere presence names the provider when spec.providerID is empty.
var providerLabelHints = []struct{ key, provider string }{
	{"eks.amazonaws.com/nodegroup", "aws"}, {"eks.amazonaws.com/capacityType", "aws"}, {"karpenter.k8s.aws/instance-family", "aws"},
	{"cloud.google.com/gke-nodepool", "gcp"}, {"cloud.google.com/gke-spot", "gcp"}, {"cloud.google.com/machine-family", "gcp"},
	{"kubernetes.azure.com/agentpool", "azure"}, {"kubernetes.azure.com/cluster", "azure"}, {"kubernetes.azure.com/scalesetpriority", "azure"},
	{"doks.digitalocean.com/node-pool", "digitalocean"}, {"lke.linode.com/pool-id", "linode"},
}

var (
	regionLabels       = []string{"topology.kubernetes.io/region", "failure-domain.beta.kubernetes.io/region"}
	zoneLabels         = []string{"topology.kubernetes.io/zone", "failure-domain.beta.kubernetes.io/zone"}
	instanceTypeLabels = []string{"node.kubernetes.io/instance-type", "beta.kubernetes.io/instance-type"}
	// poolLabels is the node-pool label, most specific first.
	poolLabels = []string{
		"eks.amazonaws.com/nodegroup", "alpha.eksctl.io/nodegroup-name",
		"karpenter.sh/nodepool", "karpenter.sh/provisioner-name",
		"cloud.google.com/gke-nodepool",
		"kubernetes.azure.com/agentpool", "agentpool",
		"doks.digitalocean.com/node-pool", "lke.linode.com/pool-id",
	}
)

// CloudNode is one node as the Cloud view sees it.
type CloudNode struct {
	Name           string `json:"name"`
	Provider       string `json:"provider"`
	ProviderSource string `json:"providerSource,omitempty"` // providerID | labels | ""
	Region         string `json:"region,omitempty"`
	Zone           string `json:"zone,omitempty"`
	InstanceType   string `json:"instanceType,omitempty"`
	Pool           string `json:"pool,omitempty"`
	PoolLabel      string `json:"poolLabel,omitempty"`
	Capacity       string `json:"capacity,omitempty"` // spot | on-demand | unknown ("" on self-managed nodes)
	Ready          bool   `json:"ready"`
}

// CloudCount is a named tally.
type CloudCount struct {
	Name  string `json:"name"`
	Count int    `json:"count"`
}

// CloudProvider is one provider with the nodes it hosts.
type CloudProvider struct {
	ID         string `json:"id"`
	Label      string `json:"label"`
	Nodes      int    `json:"nodes"`
	ReadyNodes int    `json:"readyNodes"`
	Regions    int    `json:"regions"`
	Zones      int    `json:"zones"`
	Inferred   bool   `json:"inferred,omitempty"` // every node's provider came from labels, not spec.providerID
}

// CloudZone is one provider/region/zone with its nodes, running pods and zonal volumes.
type CloudZone struct {
	Provider string `json:"provider"`
	Region   string `json:"region,omitempty"`
	Zone     string `json:"zone,omitempty"` // "" = nodes without a zone label
	Nodes    int    `json:"nodes"`
	Pods     int    `json:"pods"`
	Volumes  int    `json:"volumes"`
}

// CloudPool is one node pool (or the nodes of a provider that carry no pool label, Name "").
type CloudPool struct {
	Provider      string       `json:"provider"`
	Name          string       `json:"name"`
	Label         string       `json:"label,omitempty"` // the label key the name came from
	Nodes         int          `json:"nodes"`
	Spot          int          `json:"spot"`
	OnDemand      int          `json:"onDemand"`
	CapacityKnown int          `json:"capacityKnown"`
	InstanceTypes []CloudCount `json:"instanceTypes"`
	Zones         []CloudCount `json:"zones"`
}

// CloudInstanceType is the node count of one instance type of a provider.
type CloudInstanceType struct {
	Provider string `json:"provider"`
	Name     string `json:"name"`
	Count    int    `json:"count"`
}

// CloudCapacity is the spot / on-demand split over nodes that run on a cloud provider.
type CloudCapacity struct {
	CloudNodes  int     `json:"cloudNodes"`
	Spot        int     `json:"spot"`
	OnDemand    int     `json:"onDemand"`
	Unlabelled  int     `json:"unlabelled"`
	SpotPercent float64 `json:"spotPercent"` // of cloud nodes, 1 decimal; 0 when there are none
}

// CloudStorage is one storage provisioner seen on StorageClasses and PersistentVolumes.
type CloudStorage struct {
	Driver   string   `json:"driver"`
	Provider string   `json:"provider"` // cloud provider id, "selfmanaged" or "other"
	Classes  []string `json:"classes"`
	Volumes  int      `json:"volumes"`
	Zones    []string `json:"zones"`
}

// CloudSingleZone is a workload whose replicas all run in one zone while the cluster has more.
type CloudSingleZone struct {
	Namespace      string `json:"namespace"`
	Name           string `json:"name"`
	Kind           string `json:"kind"`
	Replicas       int    `json:"replicas"`
	Provider       string `json:"provider"`
	Region         string `json:"region,omitempty"`
	Zone           string `json:"zone"`
	PinnedByVolume bool   `json:"pinnedByVolume"` // one of its volumes exists only in that zone
}

// CloudVolumeHint says a volume and the pods that use it disagree about the zone.
type CloudVolumeHint struct {
	Kind       string   `json:"kind"` // zone-mismatch | zone-without-nodes
	Volume     string   `json:"volume"`
	Claim      string   `json:"claim"`
	VolumeZone string   `json:"volumeZone"`
	Pods       []string `json:"pods,omitempty"` // "namespace/name (zone)"
}

// CloudCoverage counts how many nodes carry each piece of metadata, so a view over a cluster that
// lacks some can say so.
type CloudCoverage struct {
	Nodes        int `json:"nodes"`
	ProviderID   int `json:"providerId"`
	Region       int `json:"region"`
	Zone         int `json:"zone"`
	InstanceType int `json:"instanceType"`
	Pool         int `json:"pool"`
	Capacity     int `json:"capacity"`
}

// CloudView is GET /api/v1/cloud.
type CloudView struct {
	// Available is true when at least one node names a cloud provider, region, zone, instance type
	// or pool. False means every node is self-managed or unlabelled.
	Available     bool                `json:"available"`
	Sample        bool                `json:"sample,omitempty"` // demo data, not a real cluster
	Note          string              `json:"note,omitempty"`
	Coverage      CloudCoverage       `json:"coverage"`
	Providers     []CloudProvider     `json:"providers"`
	Zones         []CloudZone         `json:"zones"`
	Pools         []CloudPool         `json:"pools"`
	InstanceTypes []CloudInstanceType `json:"instanceTypes"`
	Capacity      CloudCapacity       `json:"capacity"`
	Storage       []CloudStorage      `json:"storage"`
	SingleZone    []CloudSingleZone   `json:"singleZone"`
	VolumeHints   []CloudVolumeHint   `json:"volumeHints"`
	// ZoneCount is the number of distinct zones with a Ready node; single-zone findings need 2+.
	ZoneCount int `json:"zoneCount"`
}

// CloudInput is everything BuildCloudView reads.
type CloudInput struct {
	Nodes          []Node
	Pods           []Pod
	Workloads      []Workload
	Volumes        []PersistentVolumeSummary
	StorageClasses []StorageClassSummary
}

func firstLabel(labels map[string]string, keys []string) (value, key string) {
	for _, k := range keys {
		if v := strings.TrimSpace(labels[k]); v != "" {
			return v, k
		}
	}
	return "", ""
}

// providerFromID reads the scheme of spec.providerID ("aws:///eu-west-1a/i-0abc" -> "aws").
func providerFromID(providerID string) string {
	scheme, _, ok := strings.Cut(strings.TrimSpace(providerID), "://")
	if !ok || scheme == "" {
		return ""
	}
	scheme = strings.ToLower(scheme)
	if p, known := providerIDSchemes[scheme]; known {
		return p
	}
	return scheme // a provider this build does not know: show it as written
}

func capacityOf(labels map[string]string) string {
	switch strings.ToLower(labels["karpenter.sh/capacity-type"]) {
	case "spot":
		return CapacitySpot
	case "on-demand", "reserved":
		return CapacityOnDemand
	}
	switch strings.ToUpper(labels["eks.amazonaws.com/capacityType"]) {
	case "SPOT":
		return CapacitySpot
	case "ON_DEMAND", "CAPACITY_BLOCK":
		return CapacityOnDemand
	}
	if labels["cloud.google.com/gke-spot"] == "true" || labels["cloud.google.com/gke-preemptible"] == "true" {
		return CapacitySpot
	}
	switch strings.ToLower(labels["kubernetes.azure.com/scalesetpriority"]) {
	case "spot":
		return CapacitySpot
	case "regular":
		return CapacityOnDemand
	}
	switch strings.ToLower(labels["node.kubernetes.io/lifecycle"]) {
	case "spot":
		return CapacitySpot
	case "normal", "on-demand", "ondemand":
		return CapacityOnDemand
	}
	return CapacityUnknown
}

// DeriveCloudNode reads one node. It never fails: absent metadata is an empty field.
func DeriveCloudNode(n Node) CloudNode {
	out := CloudNode{Name: n.Name, Ready: n.Status == "Ready"}
	labels := n.Labels
	out.Provider, out.ProviderSource = CloudUnknown, ""
	if p := providerFromID(n.ProviderID); p != "" {
		out.Provider, out.ProviderSource = p, "providerID"
	} else {
		for _, h := range providerLabelHints {
			if _, ok := labels[h.key]; ok {
				out.Provider, out.ProviderSource = h.provider, "labels"
				break
			}
		}
	}
	out.Region, _ = firstLabel(labels, regionLabels)
	out.Zone, _ = firstLabel(labels, zoneLabels)
	if it, _ := firstLabel(labels, instanceTypeLabels); it != "" && it != "k3s" && it != "rke2" {
		out.InstanceType = it // k3s and RKE2 label every node with their own name here
	}
	out.Pool, out.PoolLabel = firstLabel(labels, poolLabels)
	if out.Provider != CloudOnPrem && out.Provider != CloudUnknown {
		out.Capacity = capacityOf(labels)
	}
	return out
}

func isCloudProvider(id string) bool { return id != CloudOnPrem && id != CloudUnknown }

func (n CloudNode) hasCloudMetadata() bool {
	return isCloudProvider(n.Provider) || n.Region != "" || n.Zone != "" || n.InstanceType != "" || n.Pool != ""
}

// volumeDriverProvider classifies a CSI driver / in-tree provisioner name.
func volumeDriverProvider(driver string) string {
	switch d := strings.ToLower(driver); {
	case d == "":
		return "other"
	case strings.Contains(d, "aws") || d == "ebs.csi.aws.com" || d == "efs.csi.aws.com" || d == "fsx.csi.aws.com":
		return "aws"
	case strings.Contains(d, "gke") || strings.Contains(d, "gce"):
		return "gcp"
	case strings.Contains(d, "azure"):
		return "azure"
	case strings.Contains(d, "openstack") || strings.Contains(d, "cinder"):
		return "openstack"
	case strings.Contains(d, "vsphere"):
		return "vsphere"
	case strings.Contains(d, "digitalocean"):
		return "digitalocean"
	case strings.Contains(d, "hetzner"):
		return "hetzner"
	case strings.Contains(d, "linode"):
		return "linode"
	case strings.Contains(d, "oraclecloud"):
		return "oracle"
	case strings.Contains(d, "ceph") || strings.Contains(d, "rook") || strings.Contains(d, "longhorn") ||
		strings.Contains(d, "local-path") || strings.Contains(d, "nfs") || strings.Contains(d, "openebs") ||
		strings.Contains(d, "topolvm") || strings.Contains(d, "zfs") || strings.Contains(d, "hostpath"):
		return "selfmanaged"
	}
	return "other"
}

func splitZones(z string) []string {
	var out []string
	for _, p := range strings.Split(z, ",") {
		if p = strings.TrimSpace(p); p != "" {
			out = append(out, p)
		}
	}
	return out
}

func sortedCounts(m map[string]int) []CloudCount {
	out := make([]CloudCount, 0, len(m))
	for k, v := range m {
		out = append(out, CloudCount{Name: k, Count: v})
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Count != out[j].Count {
			return out[i].Count > out[j].Count
		}
		return out[i].Name < out[j].Name
	})
	return out
}

func podFinished(status string) bool {
	switch status {
	case "Succeeded", "Completed", "Failed", "Evicted", "Error", "Terminating":
		return true
	}
	return false
}

// BuildCloudView derives the Cloud view. It is a pure function of its input.
func BuildCloudView(in CloudInput) CloudView {
	v := CloudView{
		Providers: []CloudProvider{}, Zones: []CloudZone{}, Pools: []CloudPool{}, InstanceTypes: []CloudInstanceType{},
		Storage: []CloudStorage{}, SingleZone: []CloudSingleZone{}, VolumeHints: []CloudVolumeHint{},
	}
	nodes := make(map[string]CloudNode, len(in.Nodes))
	order := make([]string, 0, len(in.Nodes))
	for _, n := range in.Nodes {
		cn := DeriveCloudNode(n)
		nodes[n.Name] = cn
		order = append(order, n.Name)
		v.Coverage.Nodes++
		if strings.TrimSpace(n.ProviderID) != "" {
			v.Coverage.ProviderID++
		}
		if cn.Region != "" {
			v.Coverage.Region++
		}
		if cn.Zone != "" {
			v.Coverage.Zone++
		}
		if cn.InstanceType != "" {
			v.Coverage.InstanceType++
		}
		if cn.Pool != "" {
			v.Coverage.Pool++
		}
		if cn.Capacity == CapacitySpot || cn.Capacity == CapacityOnDemand {
			v.Coverage.Capacity++
		}
		if cn.hasCloudMetadata() {
			v.Available = true
		}
	}
	if len(in.Nodes) == 0 {
		v.Note = "no-nodes"
		return v
	}
	if !v.Available {
		v.Note = "no-cloud-metadata"
	}

	type provAgg struct {
		CloudProvider
		regions, zones map[string]bool
		fromID         int
	}
	provs := map[string]*provAgg{}
	type zoneKey struct{ provider, region, zone string }
	zones := map[zoneKey]*CloudZone{}
	type poolKey struct{ provider, name string }
	type poolAgg struct {
		CloudPool
		types, zones map[string]int
	}
	pools := map[poolKey]*poolAgg{}
	types := map[[2]string]int{}
	readyZones := map[string]bool{}
	for _, name := range order {
		cn := nodes[name]
		p := provs[cn.Provider]
		if p == nil {
			p = &provAgg{CloudProvider: CloudProvider{ID: cn.Provider}, regions: map[string]bool{}, zones: map[string]bool{}}
			p.Label = CloudProviderLabels[cn.Provider]
			if p.Label == "" {
				p.Label = cn.Provider
			}
			provs[cn.Provider] = p
		}
		p.Nodes++
		if cn.Ready {
			p.ReadyNodes++
		}
		if cn.ProviderSource == "providerID" {
			p.fromID++
		}
		if cn.Region != "" {
			p.regions[cn.Region] = true
		}
		if cn.Zone != "" {
			p.zones[cn.Zone] = true
			if cn.Ready {
				readyZones[cn.Provider+"|"+cn.Zone] = true
			}
		}
		zk := zoneKey{cn.Provider, cn.Region, cn.Zone}
		z := zones[zk]
		if z == nil {
			z = &CloudZone{Provider: cn.Provider, Region: cn.Region, Zone: cn.Zone}
			zones[zk] = z
		}
		z.Nodes++

		pk := poolKey{cn.Provider, cn.Pool}
		pa := pools[pk]
		if pa == nil {
			pa = &poolAgg{CloudPool: CloudPool{Provider: cn.Provider, Name: cn.Pool, Label: cn.PoolLabel}, types: map[string]int{}, zones: map[string]int{}}
			pools[pk] = pa
		}
		pa.Nodes++
		switch cn.Capacity {
		case CapacitySpot:
			pa.Spot++
			pa.CapacityKnown++
		case CapacityOnDemand:
			pa.OnDemand++
			pa.CapacityKnown++
		}
		if cn.InstanceType != "" {
			pa.types[cn.InstanceType]++
			types[[2]string{cn.Provider, cn.InstanceType}]++
		}
		if cn.Zone != "" {
			pa.zones[cn.Zone]++
		}
		if isCloudProvider(cn.Provider) {
			v.Capacity.CloudNodes++
			switch cn.Capacity {
			case CapacitySpot:
				v.Capacity.Spot++
			case CapacityOnDemand:
				v.Capacity.OnDemand++
			default:
				v.Capacity.Unlabelled++
			}
		}
	}
	if v.Capacity.CloudNodes > 0 {
		v.Capacity.SpotPercent = float64(int(float64(v.Capacity.Spot)/float64(v.Capacity.CloudNodes)*1000+0.5)) / 10
	}
	v.ZoneCount = len(readyZones)

	for _, p := range provs {
		p.Regions, p.Zones = len(p.regions), len(p.zones)
		p.Inferred = p.fromID == 0 && isCloudProvider(p.ID)
		v.Providers = append(v.Providers, p.CloudProvider)
	}
	sort.Slice(v.Providers, func(i, j int) bool {
		a, b := v.Providers[i], v.Providers[j]
		if a.Nodes != b.Nodes {
			return a.Nodes > b.Nodes
		}
		return a.ID < b.ID
	})
	for _, pa := range pools {
		pa.InstanceTypes = sortedCounts(pa.types)
		pa.Zones = sortedCounts(pa.zones)
		sort.Slice(pa.Zones, func(i, j int) bool { return pa.Zones[i].Name < pa.Zones[j].Name })
		v.Pools = append(v.Pools, pa.CloudPool)
	}
	sort.Slice(v.Pools, func(i, j int) bool {
		a, b := v.Pools[i], v.Pools[j]
		if a.Provider != b.Provider {
			return a.Provider < b.Provider
		}
		if (a.Name == "") != (b.Name == "") {
			return a.Name != ""
		}
		return a.Name < b.Name
	})
	for k, n := range types {
		v.InstanceTypes = append(v.InstanceTypes, CloudInstanceType{Provider: k[0], Name: k[1], Count: n})
	}
	sort.Slice(v.InstanceTypes, func(i, j int) bool {
		a, b := v.InstanceTypes[i], v.InstanceTypes[j]
		if a.Count != b.Count {
			return a.Count > b.Count
		}
		if a.Provider != b.Provider {
			return a.Provider < b.Provider
		}
		return a.Name < b.Name
	})

	// zone of each pod, through its node
	podZone := func(p Pod) (zone string, known bool) {
		cn, ok := nodes[p.Node]
		if !ok || cn.Zone == "" {
			return "", false
		}
		return cn.Zone, true
	}
	for _, p := range in.Pods {
		if p.Node == "" || podFinished(p.Status) {
			continue
		}
		if cn, ok := nodes[p.Node]; ok {
			if z := zones[zoneKey{cn.Provider, cn.Region, cn.Zone}]; z != nil {
				z.Pods++
			}
		}
	}

	// volumes: provisioners, zones, and the pods that mount them
	classDriver := map[string]string{}
	for _, sc := range in.StorageClasses {
		classDriver[sc.Name] = sc.Provisioner
	}
	stor := map[string]*CloudStorage{}
	storAt := func(driver string) *CloudStorage {
		s := stor[driver]
		if s == nil {
			s = &CloudStorage{Driver: driver, Provider: volumeDriverProvider(driver), Classes: []string{}, Zones: []string{}}
			stor[driver] = s
		}
		return s
	}
	for _, sc := range in.StorageClasses {
		if sc.Provisioner == "" || sc.Provisioner == "kubernetes.io/no-provisioner" {
			continue
		}
		s := storAt(sc.Provisioner)
		s.Classes = append(s.Classes, sc.Name)
	}
	pvByClaim := map[string]PersistentVolumeSummary{}
	for _, pv := range in.Volumes {
		driver := pv.Driver
		if driver == "" {
			driver = classDriver[pv.StorageClass]
		}
		if driver != "" {
			s := storAt(driver)
			s.Volumes++
			for _, z := range splitZones(pv.Zone) {
				found := false
				for _, e := range s.Zones {
					found = found || e == z
				}
				if !found {
					s.Zones = append(s.Zones, z)
				}
			}
		}
		if pv.Claim != "" {
			pvByClaim[pv.Claim] = pv
		}
		// a zonal volume counts towards the first node's zone row that carries that zone
		if zs := splitZones(pv.Zone); len(zs) == 1 {
			for _, name := range order {
				if cn := nodes[name]; cn.Zone == zs[0] {
					zones[zoneKey{cn.Provider, cn.Region, cn.Zone}].Volumes++
					break
				}
			}
		}
	}
	for _, s := range stor {
		sort.Strings(s.Classes)
		sort.Strings(s.Zones)
		v.Storage = append(v.Storage, *s)
	}
	sort.Slice(v.Storage, func(i, j int) bool {
		a, b := v.Storage[i], v.Storage[j]
		if a.Volumes != b.Volumes {
			return a.Volumes > b.Volumes
		}
		return a.Driver < b.Driver
	})
	for _, z := range zones {
		v.Zones = append(v.Zones, *z)
	}
	sort.Slice(v.Zones, func(i, j int) bool {
		a, b := v.Zones[i], v.Zones[j]
		if a.Provider != b.Provider {
			return a.Provider < b.Provider
		}
		if a.Region != b.Region {
			return a.Region < b.Region
		}
		if (a.Zone == "") != (b.Zone == "") {
			return a.Zone != ""
		}
		return a.Zone < b.Zone
	})

	// zone hints per volume
	nodeZones := map[string]bool{}
	for _, cn := range nodes {
		if cn.Zone != "" {
			nodeZones[cn.Zone] = true
		}
	}
	type podUse struct{ label, zone string }
	usesByPV := map[string][]podUse{}
	pinned := map[string]bool{} // "ns/workload" -> a zonal volume keeps it in one zone
	for _, p := range in.Pods {
		if p.Node == "" || podFinished(p.Status) {
			continue
		}
		zone, known := podZone(p)
		for _, claim := range p.PVCs {
			pv, ok := pvByClaim[p.Namespace+"/"+claim]
			if !ok || pv.Zone == "" {
				continue
			}
			usesByPV[pv.Name] = append(usesByPV[pv.Name], podUse{label: p.Namespace + "/" + p.Name, zone: map[bool]string{true: zone, false: ""}[known]})
			if len(splitZones(pv.Zone)) == 1 && p.WorkloadID != "" {
				pinned[p.Namespace+"/"+p.WorkloadID] = true
			}
		}
	}
	for _, pv := range in.Volumes {
		zs := splitZones(pv.Zone)
		if len(zs) == 0 || pv.Status != "Bound" {
			continue
		}
		inZone := func(z string) bool {
			for _, e := range zs {
				if e == z {
					return true
				}
			}
			return false
		}
		if len(nodeZones) > 0 {
			missing := true
			for _, z := range zs {
				missing = missing && !nodeZones[z]
			}
			if missing {
				v.VolumeHints = append(v.VolumeHints, CloudVolumeHint{Kind: "zone-without-nodes", Volume: pv.Name, Claim: pv.Claim, VolumeZone: pv.Zone})
				continue
			}
		}
		var off []string
		for _, u := range usesByPV[pv.Name] {
			if u.zone != "" && !inZone(u.zone) {
				off = append(off, u.label+" ("+u.zone+")")
			}
		}
		if len(off) > 0 {
			sort.Strings(off)
			v.VolumeHints = append(v.VolumeHints, CloudVolumeHint{Kind: "zone-mismatch", Volume: pv.Name, Claim: pv.Claim, VolumeZone: pv.Zone, Pods: off})
		}
	}
	sort.Slice(v.VolumeHints, func(i, j int) bool {
		a, b := v.VolumeHints[i], v.VolumeHints[j]
		if a.Kind != b.Kind {
			return a.Kind < b.Kind
		}
		return a.Volume < b.Volume
	})

	// workloads whose replicas all sit in one zone
	if v.ZoneCount >= 2 {
		podsByWL := map[string][]Pod{}
		for _, p := range in.Pods {
			if p.Node == "" || p.WorkloadID == "" || podFinished(p.Status) {
				continue
			}
			k := p.Namespace + "/" + p.WorkloadID
			podsByWL[k] = append(podsByWL[k], p)
		}
		for _, w := range in.Workloads {
			if w.Kind == "DaemonSet" {
				continue // one pod per node is spread by design
			}
			ps := podsByWL[w.Namespace+"/"+w.Name]
			if len(ps) < 2 {
				continue
			}
			seen := map[string]bool{}
			complete := true
			var first CloudNode
			for _, p := range ps {
				cn, ok := nodes[p.Node]
				if !ok || cn.Zone == "" {
					complete = false // a replica on a node with no zone: do not guess
					break
				}
				if len(seen) == 0 {
					first = cn
				}
				seen[cn.Provider+"|"+cn.Zone] = true
			}
			if !complete || len(seen) != 1 {
				continue
			}
			v.SingleZone = append(v.SingleZone, CloudSingleZone{
				Namespace: w.Namespace, Name: w.Name, Kind: w.Kind, Replicas: len(ps),
				Provider: first.Provider, Region: first.Region, Zone: first.Zone,
				PinnedByVolume: pinned[w.Namespace+"/"+w.Name],
			})
		}
		sort.Slice(v.SingleZone, func(i, j int) bool {
			a, b := v.SingleZone[i], v.SingleZone[j]
			if a.PinnedByVolume != b.PinnedByVolume {
				return !a.PinnedByVolume // unpinned (fixable) first
			}
			if a.Replicas != b.Replicas {
				return a.Replicas > b.Replicas
			}
			return a.Namespace+"/"+a.Name < b.Namespace+"/"+b.Name
		})
	}
	return v
}

// CloudSampler is implemented by the demo provider (and forwarded by SwitchableProvider): it
// returns a canned multi-cloud cluster, ok=true, instead of reading real nodes.
type CloudSampler interface {
	CloudSample(context.Context) (in CloudInput, ok bool, err error)
}

// GetCloud builds the Cloud view for a provider. Demo mode supplies its own multi-cloud sample
// (marked Sample); every other provider is read through the normal list methods.
func GetCloud(ctx context.Context, p Provider) (CloudView, error) {
	if s, ok := p.(CloudSampler); ok {
		in, isSample, err := s.CloudSample(ctx)
		if err != nil {
			return CloudView{}, err
		}
		if isSample {
			v := BuildCloudView(in)
			v.Sample = true
			return v, nil
		}
	}
	nodes, err := p.ListNodes(ctx)
	if err != nil {
		return CloudView{}, err
	}
	in := CloudInput{Nodes: nodes}
	// The rest sharpens the view but is not needed for it: a missing permission leaves that part empty.
	in.Pods, _ = p.ListPods(ctx, "all")
	in.Workloads, _ = p.ListWorkloads(ctx, "all")
	in.Volumes, _ = p.ListPersistentVolumes(ctx)
	in.StorageClasses, _ = p.ListStorageClasses(ctx)
	return BuildCloudView(in), nil
}
