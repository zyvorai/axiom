//go:build kubernetes

package platform

import (
	"context"
	"testing"

	corev1 "k8s.io/api/core/v1"
	metav1 "k8s.io/apimachinery/pkg/apis/meta/v1"
	k8sfake "k8s.io/client-go/kubernetes/fake"
)

func pvWithZoneTerm(key string, values ...string) corev1.PersistentVolume {
	return corev1.PersistentVolume{Spec: corev1.PersistentVolumeSpec{NodeAffinity: &corev1.VolumeNodeAffinity{Required: &corev1.NodeSelector{
		NodeSelectorTerms: []corev1.NodeSelectorTerm{{MatchExpressions: []corev1.NodeSelectorRequirement{{Key: key, Operator: corev1.NodeSelectorOpIn, Values: values}}}},
	}}}}
}

func TestPVZoneAndDriver(t *testing.T) {
	ebs := pvWithZoneTerm("topology.ebs.csi.aws.com/zone", "eu-west-1b")
	ebs.Spec.CSI = &corev1.CSIPersistentVolumeSource{Driver: "ebs.csi.aws.com"}
	gce := pvWithZoneTerm("topology.gke.io/zone", "europe-west1-b__europe-west1-c")
	gce.Spec.CSI = &corev1.CSIPersistentVolumeSource{Driver: "pd.csi.storage.gke.io"}
	az := pvWithZoneTerm("topology.disk.csi.azure.com/zone", "westeurope-2")
	az.Spec.CSI = &corev1.CSIPersistentVolumeSource{Driver: "disk.csi.azure.com"}
	intree := corev1.PersistentVolume{ObjectMeta: metav1.ObjectMeta{Labels: map[string]string{"topology.kubernetes.io/zone": "us-east-1c", "failure-domain.beta.kubernetes.io/zone": "us-east-1c"}}}
	intree.Spec.AWSElasticBlockStore = &corev1.AWSElasticBlockStoreVolumeSource{VolumeID: "vol-1"}
	provisioned := corev1.PersistentVolume{ObjectMeta: metav1.ObjectMeta{Annotations: map[string]string{"pv.kubernetes.io/provisioned-by": "rancher.io/local-path"}}}
	notIn := pvWithZoneTerm("topology.kubernetes.io/zone", "z1")
	notIn.Spec.NodeAffinity.Required.NodeSelectorTerms[0].MatchExpressions[0].Operator = corev1.NodeSelectorOpNotIn
	for _, c := range []struct {
		name         string
		pv           corev1.PersistentVolume
		driver, zone string
	}{
		{"ebs csi", ebs, "ebs.csi.aws.com", "eu-west-1b"},
		{"gke regional disk", gce, "pd.csi.storage.gke.io", "europe-west1-b,europe-west1-c"},
		{"azure disk", az, "disk.csi.azure.com", "westeurope-2"},
		{"in-tree EBS with zone labels", intree, "kubernetes.io/aws-ebs", "us-east-1c"},
		{"provisioned-by annotation, no zone", provisioned, "rancher.io/local-path", ""},
		{"NotIn is not a zone", notIn, "", ""},
		{"empty", corev1.PersistentVolume{}, "", ""},
	} {
		if d, z := pvDriver(c.pv), pvZone(c.pv); d != c.driver || z != c.zone {
			t.Errorf("%s: got %q %q, want %q %q", c.name, d, z, c.driver, c.zone)
		}
	}
}

func TestListNodesCarriesProviderIDAndLabels(t *testing.T) {
	cs := k8sfake.NewSimpleClientset(&corev1.Node{ObjectMeta: metav1.ObjectMeta{Name: "n1", Labels: map[string]string{"topology.kubernetes.io/zone": "eu-west-1a"}}, Spec: corev1.NodeSpec{ProviderID: "aws:///eu-west-1a/i-1"}})
	k := &KubernetesProvider{client: cs}
	nodes, err := k.ListNodes(context.Background())
	if err != nil || len(nodes) != 1 || nodes[0].ProviderID != "aws:///eu-west-1a/i-1" {
		t.Fatalf("%v %+v", err, nodes)
	}
	v, err := GetCloud(context.Background(), k)
	if err != nil || !v.Available || v.Providers[0].ID != "aws" || v.Zones[0].Zone != "eu-west-1a" {
		t.Fatalf("%v %+v", err, v)
	}
}
