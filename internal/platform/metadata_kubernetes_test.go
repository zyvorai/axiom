//go:build kubernetes

package platform

import (
	"context"
	"encoding/json"
	"testing"

	appsv1 "k8s.io/api/apps/v1"
	corev1 "k8s.io/api/core/v1"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	k8sfake "k8s.io/client-go/kubernetes/fake"
)

func TestMergePatchBodyNamesOnlyTheChangedKeys(t *testing.T) {
	p := MetadataPatch{
		Labels:      MetadataChange{Set: map[string]string{"team": "core"}, Remove: []string{"old"}},
		Annotations: MetadataChange{Set: map[string]string{"example.com/n": "x"}},
	}
	b, err := p.mergePatchBody()
	if err != nil {
		t.Fatal(err)
	}
	var got map[string]map[string]map[string]any
	if err := json.Unmarshal(b, &got); err != nil {
		t.Fatal(err)
	}
	if got["metadata"]["labels"]["team"] != "core" || got["metadata"]["labels"]["old"] != nil {
		t.Fatalf("labels: %s", b)
	}
	if _, present := got["metadata"]["labels"]["old"]; !present {
		t.Fatalf("a removal must be an explicit null: %s", b)
	}
	if got["metadata"]["annotations"]["example.com/n"] != "x" {
		t.Fatalf("annotations: %s", b)
	}
}

func TestKubernetesPatchMetadataKeepsOtherKeys(t *testing.T) {
	cs := k8sfake.NewSimpleClientset(
		&appsv1.Deployment{ObjectMeta: metav1.ObjectMeta{Namespace: "shop", Name: "web", Labels: map[string]string{"app": "web", "old": "1"}, Annotations: map[string]string{"deployment.kubernetes.io/revision": "4"}}},
		&corev1.Node{ObjectMeta: metav1.ObjectMeta{Name: "n1", Labels: map[string]string{"kubernetes.io/hostname": "n1"}}},
		&corev1.Namespace{ObjectMeta: metav1.ObjectMeta{Name: "shop", Labels: map[string]string{"kubernetes.io/metadata.name": "shop"}}},
	)
	k := &KubernetesProvider{client: cs}
	ctx := context.Background()
	p := MetadataPatch{Labels: MetadataChange{Set: map[string]string{"team": "core"}, Remove: []string{"old"}}, Annotations: MetadataChange{Set: map[string]string{"example.com/n": "x"}}}

	res, err := k.PatchMetadata(ctx, "deployment", "shop", "web", p)
	if err != nil {
		t.Fatal(err)
	}
	if res.Labels["team"] != "core" || res.Labels["app"] != "web" || res.Labels["old"] != "" {
		t.Errorf("labels after patch: %v", res.Labels)
	}
	if res.Annotations["deployment.kubernetes.io/revision"] != "4" || res.Annotations["example.com/n"] != "x" {
		t.Errorf("annotations after patch: %v", res.Annotations)
	}
	d, _ := cs.AppsV1().Deployments("shop").Get(ctx, "web", metav1.GetOptions{})
	if d.Labels["team"] != "core" {
		t.Errorf("not stored: %v", d.Labels)
	}

	if r, err := k.PatchMetadata(ctx, "Node", "", "n1", p); err != nil || r.Labels["kubernetes.io/hostname"] != "n1" || r.Labels["team"] != "core" {
		t.Errorf("node: %+v %v", r, err)
	}
	if r, err := k.PatchMetadata(ctx, "Namespace", "", "shop", p); err != nil || r.Labels["kubernetes.io/metadata.name"] != "shop" || r.Labels["team"] != "core" {
		t.Errorf("namespace: %+v %v", r, err)
	}
	if _, err := k.PatchMetadata(ctx, "Pod", "shop", "x", p); err == nil {
		t.Error("an unsupported kind must be refused")
	}
	if _, err := k.PatchMetadata(ctx, "Deployment", "shop", "web", MetadataPatch{Labels: MetadataChange{Set: map[string]string{"kubernetes.io/x": "y"}}}); err == nil {
		t.Error("a reserved key must be refused before the API call")
	}
}
