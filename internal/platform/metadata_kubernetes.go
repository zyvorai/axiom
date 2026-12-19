//go:build kubernetes

package platform

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"

	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	"k8s.io/apimachinery/pkg/types"
)

// mergePatchBody builds the JSON merge patch {"metadata":{"labels":{k:v,k2:null}, ...}}. Only the
// named keys appear, so every other label and annotation is left as it is.
func (p MetadataPatch) mergePatchBody() ([]byte, error) {
	meta := map[string]any{}
	one := func(c MetadataChange) map[string]any {
		m := map[string]any{}
		for k, v := range c.Set {
			m[k] = v
		}
		for _, k := range c.Remove {
			m[k] = nil
		}
		return m
	}
	if m := one(p.Labels); len(m) > 0 {
		meta["labels"] = m
	}
	if m := one(p.Annotations); len(m) > 0 {
		meta["annotations"] = m
	}
	return json.Marshal(map[string]any{"metadata": meta})
}

// PatchMetadata merge-patches metadata.labels / metadata.annotations of a workload (its own
// metadata, not the pod template, so nothing rolls out), a Node or a Namespace.
func (k *KubernetesProvider) PatchMetadata(ctx context.Context, kind, namespace, name string, patch MetadataPatch) (MetadataResult, error) {
	canon, ok := metadataKindOK(kind)
	if !ok {
		return MetadataResult{}, NewStatusError(http.StatusBadRequest, fmt.Errorf("unsupported kind: %s", kind))
	}
	if err := patch.Validate(); err != nil {
		return MetadataResult{}, err
	}
	body, err := patch.mergePatchBody()
	if err != nil {
		return MetadataResult{}, err
	}
	res := MetadataResult{Kind: canon, Namespace: namespace, Name: name}
	opts := metav1.PatchOptions{}
	switch canon {
	case "Deployment":
		o, err := k.client.AppsV1().Deployments(namespace).Patch(ctx, name, types.MergePatchType, body, opts)
		if err != nil {
			return res, err
		}
		res.Labels, res.Annotations = o.Labels, o.Annotations
	case "StatefulSet":
		o, err := k.client.AppsV1().StatefulSets(namespace).Patch(ctx, name, types.MergePatchType, body, opts)
		if err != nil {
			return res, err
		}
		res.Labels, res.Annotations = o.Labels, o.Annotations
	case "DaemonSet":
		o, err := k.client.AppsV1().DaemonSets(namespace).Patch(ctx, name, types.MergePatchType, body, opts)
		if err != nil {
			return res, err
		}
		res.Labels, res.Annotations = o.Labels, o.Annotations
	case "Node":
		res.Namespace = ""
		o, err := k.client.CoreV1().Nodes().Patch(ctx, name, types.MergePatchType, body, opts)
		if err != nil {
			return res, err
		}
		res.Labels, res.Annotations = o.Labels, o.Annotations
	case "Namespace":
		res.Namespace = ""
		o, err := k.client.CoreV1().Namespaces().Patch(ctx, name, types.MergePatchType, body, opts)
		if err != nil {
			return res, err
		}
		res.Labels, res.Annotations = o.Labels, o.Annotations
	}
	return res, nil
}
