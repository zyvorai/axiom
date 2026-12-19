package platform

import (
	"context"
	"fmt"
	"net/http"
	"strings"
)

// demoMeta is the editable metadata the demo keeps for nodes, namespaces and workload annotations
// (a workload's labels live on the Workload itself).
type demoMeta struct {
	Labels      map[string]string
	Annotations map[string]string
}

func copyStrMap(m map[string]string) map[string]string {
	out := make(map[string]string, len(m))
	for k, v := range m {
		out[k] = v
	}
	return out
}

// demoBaseMetadata is what a fresh demo object carries, including a few system-owned keys so the
// editor's read-only handling is visible.
func demoBaseMetadata(kind, name string) (labels, annotations map[string]string) {
	switch kind {
	case "Node":
		labels = map[string]string{"kubernetes.io/hostname": name, "kubernetes.io/os": "linux", "topology.kubernetes.io/zone": "zone-a"}
		for _, n := range demoBaseNodes() {
			if n.Name == name {
				if n.Role == "server" {
					labels["node-role.kubernetes.io/control-plane"] = "true"
				} else {
					labels["node-role.kubernetes.io/worker"] = "true"
				}
			}
		}
		annotations = map[string]string{"node.alpha.kubernetes.io/ttl": "0"}
	case "Namespace":
		labels = map[string]string{"kubernetes.io/metadata.name": name}
		annotations = map[string]string{}
	default:
		labels = map[string]string{"app": name}
		annotations = map[string]string{}
		if kind == "Deployment" {
			annotations["deployment.kubernetes.io/revision"] = "3"
		}
	}
	return labels, annotations
}

func demoMetaKey(kind, ns, name string) string { return kind + "|" + ns + "|" + name }

// demoMetadataLocked returns the current labels and annotations of an object (caller holds d.mu).
func (d *DemoProvider) demoMetadataLocked(kind, ns, name string) (labels, annotations map[string]string) {
	labels, annotations = demoBaseMetadata(kind, name)
	if kind == "Deployment" || kind == "StatefulSet" || kind == "DaemonSet" {
		if w, ok := d.workloads[key(ns, kind, name)]; ok {
			for k, v := range w.Labels {
				labels[k] = v
			}
		}
	}
	if m, ok := d.meta[demoMetaKey(kind, ns, name)]; ok {
		if m.Labels != nil && kind != "Deployment" && kind != "StatefulSet" && kind != "DaemonSet" {
			labels = copyStrMap(m.Labels)
		}
		if m.Annotations != nil {
			annotations = copyStrMap(m.Annotations)
		}
	}
	return labels, annotations
}

func (d *DemoProvider) PatchMetadata(ctx context.Context, kind, namespace, name string, patch MetadataPatch) (MetadataResult, error) {
	canon, ok := metadataKindOK(kind)
	if !ok {
		return MetadataResult{}, NewStatusError(http.StatusBadRequest, fmt.Errorf("unsupported kind: %s", kind))
	}
	if err := patch.Validate(); err != nil {
		return MetadataResult{}, err
	}
	if canon == "Node" || canon == "Namespace" {
		namespace = ""
	}
	// existence (ListNamespaces and demoNodeExists take their own locks, so check before locking)
	switch canon {
	case "Node":
		if !demoNodeExists(name) {
			return MetadataResult{}, notFoundf("node %s not found", name)
		}
	case "Namespace":
		list, _ := d.ListNamespaces(ctx)
		found := false
		for _, n := range list {
			found = found || n.Name == name
		}
		if !found {
			return MetadataResult{}, notFoundf("namespace %s not found", name)
		}
	default:
		if !d.resourceExists(namespace, canon, name) {
			return MetadataResult{}, notFoundf("%s %s/%s not found", strings.ToLower(canon), namespace, name)
		}
	}
	d.mu.Lock()
	defer d.mu.Unlock()
	if d.meta == nil {
		d.meta = map[string]*demoMeta{}
	}
	labels, annotations := d.demoMetadataLocked(canon, namespace, name)
	labels = applyMetadataChange(labels, patch.Labels)
	annotations = applyMetadataChange(annotations, patch.Annotations)
	d.meta[demoMetaKey(canon, namespace, name)] = &demoMeta{Labels: labels, Annotations: annotations}
	if w, ok := d.workloads[key(namespace, canon, name)]; ok {
		w.Labels = copyStrMap(labels)
		d.workloads[key(namespace, canon, name)] = w
	}
	return MetadataResult{Kind: canon, Namespace: namespace, Name: name, Labels: copyStrMap(labels), Annotations: copyStrMap(annotations)}, nil
}
