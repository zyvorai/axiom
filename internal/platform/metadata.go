package platform

import (
	"fmt"
	"net/http"
	"regexp"
	"sort"
	"strings"
)

// MetadataChange is a merge-style edit of one metadata map: keys to set (add or overwrite) and keys
// to remove. Nothing outside the named keys is touched, so system labels and annotations that the
// editor never saw survive an edit, and the inverse of a change is always another MetadataChange
// (that is what the UI's Undo sends).
type MetadataChange struct {
	Set    map[string]string `json:"set,omitempty"`
	Remove []string          `json:"remove,omitempty"`
}

// MetadataPatch edits metadata.labels and metadata.annotations of one object.
type MetadataPatch struct {
	Labels      MetadataChange `json:"labels"`
	Annotations MetadataChange `json:"annotations"`
}

// MetadataResult is the object's labels and annotations after the patch.
type MetadataResult struct {
	Kind        string            `json:"kind"`
	Namespace   string            `json:"namespace,omitempty"`
	Name        string            `json:"name"`
	Labels      map[string]string `json:"labels"`
	Annotations map[string]string `json:"annotations"`
}

const (
	// maxMetadataEdits bounds one request.
	maxMetadataEdits = 100
	// maxAnnotationBytes is Kubernetes' limit for all annotations of an object together.
	maxAnnotationBytes = 256 * 1024
)

var (
	metaNameRE  = regexp.MustCompile(`^[A-Za-z0-9]([-A-Za-z0-9_.]*[A-Za-z0-9])?$`)
	metaValueRE = regexp.MustCompile(`^(([A-Za-z0-9][-A-Za-z0-9_.]*)?[A-Za-z0-9])?$`)
	metaDNSRE   = regexp.MustCompile(`^[a-z0-9]([-a-z0-9]*[a-z0-9])?(\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*$`)
)

func badMetadata(format string, a ...any) error {
	return NewStatusError(http.StatusBadRequest, fmt.Errorf(format, a...))
}

// ReservedMetadataKey reports keys owned by Kubernetes itself (kubernetes.io, k8s.io and their
// subdomains, except the recommended app.kubernetes.io labels) or by Axiom (axiom.zyvor.dev: seal,
// intent and ownership markers). They are shown read-only and refused on write.
func ReservedMetadataKey(key string) bool {
	prefix, _, ok := strings.Cut(key, "/")
	if !ok {
		return false
	}
	switch {
	case prefix == "app.kubernetes.io":
		return false
	case prefix == "kubernetes.io", prefix == "k8s.io", strings.HasSuffix(prefix, ".kubernetes.io"), strings.HasSuffix(prefix, ".k8s.io"):
		return true
	case prefix == "axiom.zyvor.dev", strings.HasSuffix(prefix, ".axiom.zyvor.dev"):
		return true
	}
	return false
}

// ValidateMetadataKey applies the Kubernetes qualified-name rule: an optional DNS-subdomain prefix
// (at most 253 characters) and "/", then a name of at most 63 alphanumerics, '-', '_' or '.',
// starting and ending with an alphanumeric.
func ValidateMetadataKey(key string) error {
	if key == "" {
		return badMetadata("a key is required")
	}
	prefix, name := "", key
	if i := strings.Index(key, "/"); i >= 0 {
		prefix, name = key[:i], key[i+1:]
		if strings.Contains(name, "/") {
			return badMetadata("key %q has more than one '/'", key)
		}
		if prefix == "" {
			return badMetadata("key %q has an empty prefix", key)
		}
		if len(prefix) > 253 || !metaDNSRE.MatchString(prefix) {
			return badMetadata("key %q: the prefix must be a lowercase DNS subdomain of at most 253 characters", key)
		}
	}
	if name == "" || len(name) > 63 || !metaNameRE.MatchString(name) {
		return badMetadata("key %q: the name must be 1 to 63 characters (letters, digits, '-', '_', '.') and start and end with a letter or digit", key)
	}
	return nil
}

// ValidateLabelValue applies the Kubernetes label value rule (empty, or up to 63 characters).
func ValidateLabelValue(key, value string) error {
	if len(value) > 63 || !metaValueRE.MatchString(value) {
		return badMetadata("label %q: the value must be at most 63 characters (letters, digits, '-', '_', '.') and start and end with a letter or digit", key)
	}
	return nil
}

func (c MetadataChange) keys() []string {
	out := make([]string, 0, len(c.Set)+len(c.Remove))
	for k := range c.Set {
		out = append(out, k)
	}
	return append(out, c.Remove...)
}

func (c MetadataChange) validate(kind string, label bool) error {
	removed := map[string]bool{}
	for _, k := range c.Remove {
		if err := ValidateMetadataKey(k); err != nil {
			return err
		}
		if removed[k] {
			return badMetadata("%s %q is listed twice", kind, k)
		}
		removed[k] = true
	}
	size := 0
	for k, v := range c.Set {
		if err := ValidateMetadataKey(k); err != nil {
			return err
		}
		if removed[k] {
			return badMetadata("%s %q is both set and removed", kind, k)
		}
		if label {
			if err := ValidateLabelValue(k, v); err != nil {
				return err
			}
		}
		size += len(k) + len(v)
	}
	if !label && size > maxAnnotationBytes {
		return badMetadata("annotations are limited to %d KiB in total", maxAnnotationBytes/1024)
	}
	for _, k := range c.keys() {
		if ReservedMetadataKey(k) {
			return badMetadata("%s %q is managed by Kubernetes or Axiom and cannot be edited here", kind, k)
		}
	}
	return nil
}

// Validate checks the whole patch before any provider touches the cluster.
func (p MetadataPatch) Validate() error {
	n := len(p.Labels.Set) + len(p.Labels.Remove) + len(p.Annotations.Set) + len(p.Annotations.Remove)
	if n == 0 {
		return badMetadata("nothing to change")
	}
	if n > maxMetadataEdits {
		return badMetadata("at most %d changes per request", maxMetadataEdits)
	}
	if err := p.Labels.validate("label", true); err != nil {
		return err
	}
	return p.Annotations.validate("annotation", false)
}

// Summary describes the patch for the audit log: counts and key names, never values (annotation
// values can hold anything).
func (p MetadataPatch) Summary() string {
	part := func(kind string, c MetadataChange) string {
		if len(c.Set) == 0 && len(c.Remove) == 0 {
			return ""
		}
		set := make([]string, 0, len(c.Set))
		for k := range c.Set {
			set = append(set, k)
		}
		sort.Strings(set)
		rm := append([]string(nil), c.Remove...)
		sort.Strings(rm)
		s := kind
		if len(set) > 0 {
			s += " set " + strings.Join(set, ",")
		}
		if len(rm) > 0 {
			s += " removed " + strings.Join(rm, ",")
		}
		return s
	}
	return strings.TrimSpace(part("labels", p.Labels) + "; " + part("annotations", p.Annotations))
}

// applyMetadataChange returns a copy of cur with the change applied (the demo provider and tests).
func applyMetadataChange(cur map[string]string, c MetadataChange) map[string]string {
	out := make(map[string]string, len(cur)+len(c.Set))
	for k, v := range cur {
		out[k] = v
	}
	for _, k := range c.Remove {
		delete(out, k)
	}
	for k, v := range c.Set {
		out[k] = v
	}
	return out
}

// metadataKindOK reports whether PatchMetadata handles kind: the three workload kinds, Node and
// Namespace.
func metadataKindOK(kind string) (string, bool) {
	switch strings.ToLower(kind) {
	case "deployment":
		return "Deployment", true
	case "statefulset":
		return "StatefulSet", true
	case "daemonset":
		return "DaemonSet", true
	case "node":
		return "Node", true
	case "namespace":
		return "Namespace", true
	}
	return "", false
}
