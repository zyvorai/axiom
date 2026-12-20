# Cloud view

**Cluster -> Cloud** (`/cloud`) shows where the nodes and volumes of the cluster run: provider, region, zone, instance type, node pool, spot share, storage provisioners, workloads that sit in one zone and volumes whose zone disagrees with their pods.

It is built **only from metadata Kubernetes already holds** about nodes, volumes and pods. Axiom calls no cloud API, needs no cloud credential and shows **no prices or bills**. For cost see Ops -> Cost; the experimental invoice reconciliation (Settings, see [API.md](API.md) *Actual bill*) is separate and is the only part of Axiom that talks to a cloud billing API.

## Where each value comes from

| Shown | Read from |
| --- | --- |
| Provider | the scheme of `spec.providerID` (`aws://`, `gce://`, `azure://`, `openstack://`, `vsphere://`, `digitalocean://`, `hcloud://`, `linode://`, `oci://`, `ibm://`, `scaleway://` ...). `k3s://`, `kind://`, `kubevirt://`, `metal3://` and similar count as **Self-managed**. An unknown scheme is shown as written. With no provider ID, a provider-specific label (for example `eks.amazonaws.com/nodegroup`) names the provider and the row is marked *from labels*; with neither, the node is **No provider ID**. |
| Region, zone | `topology.kubernetes.io/region` and `/zone` (the older `failure-domain.beta.kubernetes.io/*` as a fallback) |
| Instance type | `node.kubernetes.io/instance-type` (`beta.kubernetes.io/instance-type` as a fallback). The values `k3s` and `rke2`, which those distributions put on every node, are ignored. |
| Node pool | first of `eks.amazonaws.com/nodegroup`, `alpha.eksctl.io/nodegroup-name`, `karpenter.sh/nodepool`, `karpenter.sh/provisioner-name`, `cloud.google.com/gke-nodepool`, `kubernetes.azure.com/agentpool`, `agentpool`, `doks.digitalocean.com/node-pool`, `lke.linode.com/pool-id` |
| Spot / on-demand | `karpenter.sh/capacity-type`, `eks.amazonaws.com/capacityType`, `cloud.google.com/gke-spot` / `gke-preemptible`, `kubernetes.azure.com/scalesetpriority`, `node.kubernetes.io/lifecycle` |
| Storage provisioner | `StorageClass.provisioner`, and for each PersistentVolume its CSI driver, in-tree plugin or `pv.kubernetes.io/provisioned-by` (`ebs.csi.aws.com`, `pd.csi.storage.gke.io`, `disk.csi.azure.com`, `rbd.csi.ceph.com` ...) |
| Volume zone | the PersistentVolume's required node affinity (`topology.kubernetes.io/zone` and the `topology.ebs.csi.aws.com/zone`, `topology.gke.io/zone`, `topology.disk.csi.azure.com/zone` keys), else its zone labels. A regional disk lists several zones. |

## What it does not guess

- A cloud node with **no capacity label** is counted as *no capacity label*, never as on-demand: GKE and AKS label only their spot pools. The spot share is spot nodes divided by all cloud nodes.
- When some nodes lack a piece of metadata the page says which, and the figures cover only the nodes that have it. When **no** node has any cloud metadata (a plain k3s or kubeadm cluster) the page says so instead of drawing empty charts.
- **Workloads in one zone**: a Deployment or StatefulSet with two or more running replicas that all sit in one zone while Ready nodes exist in at least two. DaemonSets are skipped, and a workload with a replica on a node without a zone label is not reported. The finding says whether one of its volumes exists only in that zone (then the zone is probably not a mistake). Axiom reads where pods run; it does not read topology spread constraints or anti-affinity, so treat the list as a prompt to look, not as a defect list.
- **Volumes and pod zones**: *A pod runs in another zone* (a bound volume in zone X is used by a pod on a node in zone Y) and *No node in the volume's zone*. Only Bound volumes with a zone are checked.

## Demo mode

Demo mode shows a made-up hybrid cluster (4 AWS nodes in an EKS node group, 3 spot Karpenter nodes, 3 GKE nodes plus 2 spot, 3 AKS nodes, 4 self-managed k3s nodes) with zonal volumes, one workload that is pinned to a zone by its volume, one that is not, and two volume hints. It is independent of the four-node Nodes page and is marked **Sample data**.

## API

`GET /api/v1/cloud` (read-only, every role except namespace-restricted accounts, which get `403` because the view lists workloads and claims of every namespace):

```json
{
  "available": true, "sample": false, "note": "", "zoneCount": 3,
  "coverage": {"nodes","providerId","region","zone","instanceType","pool","capacity"},
  "providers": [{"id","label","nodes","readyNodes","regions","zones","inferred"}],
  "zones": [{"provider","region","zone","nodes","pods","volumes"}],
  "pools": [{"provider","name","label","nodes","spot","onDemand","capacityKnown","instanceTypes":[{"name","count"}],"zones":[{"name","count"}]}],
  "instanceTypes": [{"provider","name","count"}],
  "capacity": {"cloudNodes","spot","onDemand","unlabelled","spotPercent"},
  "storage": [{"driver","provider","classes","volumes","zones"}],
  "singleZone": [{"namespace","name","kind","replicas","provider","region","zone","pinnedByVolume"}],
  "volumeHints": [{"kind":"zone-mismatch|zone-without-nodes","volume","claim","volumeZone","pods"}]
}
```

`available:false` carries `note` `no-nodes` or `no-cloud-metadata`. `GET /api/v1/nodes` now returns `providerId` and `GET /api/v1/persistentvolumes` returns `driver` and `zone`.

## Where it is not verified

The derivation is unit-tested with fixtures for AWS (EKS, Karpenter), Google Cloud (GKE), Azure (AKS), OpenStack, vSphere, DigitalOcean, Hetzner, k3s, kind, missing labels and mixed clusters, and the Kubernetes provider's volume parsing with a fake clientset. It has **not been run against real EKS, GKE or AKS clusters**; label names follow each provider's documentation.
