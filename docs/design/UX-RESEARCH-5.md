# UX research, pass 5

Method: every top-level route (31 pages) was loaded in a demo-mode build at 1440x900 and 390x844, dark and
light (124 screenshots), with a script measuring horizontal overflow, text under 12 px, heading count and
unnamed SVGs. A subset was then read by eye (Overview, Getting started, Nodes, Storage) and the Overview
was checked in a real Chrome tab in dark mode. Detail routes (`/pods/:ns/:name` and similar) and the
320 px width were not re-walked in this pass. Comparison with Lens, k9s, Headlamp, Rancher and Portainer is
from the author's knowledge of those products, not from running them today.

## Measured

| Check | Result |
|---|---|
| Page-level horizontal overflow, 1440 and 390, both themes | none on 31 routes |
| One `h1` per page | yes on all 31 |
| SVGs without a name or `aria-hidden` | none |
| Text smaller than 12 px | present on every page; worst: Cloud 43 elements, Storage 43, Quotas 31, Overview 26, Backups 24, Alerts 22 |

## Still weak against apple.com polish

1. **Charts told you little.** The Overview CPU/Memory area charts had hidden axes (no units, no scale),
   a one-line accessible name, no text summary, no keyboard readout, and two series told apart by colour
   only. The time axis was blank in demo data because `at` is "HH:MM" or "Now", not an ISO date, and the
   chart tried to parse it as a date. (Fixed in this pass.)
2. **No cluster "story".** The hero says HEALTHY and shows a ready ring, but nothing says what to look at
   first. A person has to scan eight cards to find the failing pod. (Fixed.)
3. **Small type.** 10 to 11.5 px labels in chart legends, tags and table captions (see counts). Below the
   12 px the rest of the app uses. Not fixed here; changing it moves every visual baseline.
4. **First-run.** Getting started lists six steps with equal weight and a bare progress bar (no progressbar
   role, no hint which step is next). An empty cluster showed an all-zero Overview. (Fixed.)
5. **Capacity is only shown as pod counts per node on the Nodes page cards**, not compared across nodes.
   (Fixed: pod load per node.)
6. **Storage bars truncate class names** ("zyvor-cephfs-shar...") with only a `title` for the full name.
   Not fixed.
7. **Motion**: reveal-on-scroll is consistent and respects reduced motion; the hero ring count-up runs while
   the page is already readable, which made the first screenshot show half-filled values. Acceptable, noted.
8. **i18n**: all new strings exist in the 8 locales; machine-quality translations of the new strings should be
   reviewed by a native speaker (as with earlier passes).
9. **Density**: tables fit their cards on phones (pass 4); detail pages still stack long single columns at 390.

## What comparable consoles have that Axiom lacks, and whether Axiom's data allows it

Ranked by value for effort, restricted to what Axiom already reads (no new backend dependency):

| Rank | Feature | Seen in | Feasible now? | Status |
|---|---|---|---|---|
| 1 | "What needs attention" summary on the landing page | Rancher cluster dashboard, Headlamp home | yes: pods, nodes, events, VM counts | built |
| 2 | Readable charts: units, takeaway, keyboard readout | Rancher/Lens metrics panels | yes | built (usage trend) |
| 3 | Per-node pod load / capacity comparison | Lens cluster overview, Rancher node list | yes: `pods` and `allocatablePods` | built |
| 4 | Guided first run with a clear next step | Portainer onboarding | yes | built |
| 5 | Empty-cluster first-run pointer | Portainer, Headlamp | yes | built |
| 6 | Resource requests vs limits vs node allocatable per namespace | Lens, k9s `popeye`-style sanitizer | partly: pods expose cpu/mem limits only, no requests | not built |
| 7 | Rollout history timeline and replica trend | Rancher, Lens | no: no history is stored | not built |
| 8 | PVC usage (used vs size) | Rancher, Lens (with metrics) | no: not exposed by the API | not built |
| 9 | Port-forward from the UI | Lens, Headlamp | needs a new backend streaming endpoint | not built |
| 10 | Multi-select bulk actions in tables | Portainer, Rancher | yes, but needs per-resource safety rules and undo for each | not built |
| 11 | Cluster-scoped search across all resource kinds | Lens, k9s `:` command | partly: command palette searches pages and some resources | not built |
| 12 | Pod resource sparklines (CPU/memory per pod) | Lens, Rancher | only where `/nodes/{n}/metrics` exists; no pod metrics endpoint | not built |
| 13 | Raise all small type to >= 12 px | apple.com | yes, but moves every visual baseline | not built |
| 14 | Storage bar labels that wrap instead of truncating | | yes | not built |

## Implemented in this pass

Usage trend chart (takeaway, units, labelled axis, summary, legend by line style and marker shape, keyboard
readout, honest empty state); Overview story; pod load per node; Getting started next step, progress
semantics and required-steps counter; first-run state for an empty cluster. Unit tests for the data logic
(`frontend/scripts/chartData.test.mjs`) and Playwright `e2e/tests/flows-pass5.spec.js`.
