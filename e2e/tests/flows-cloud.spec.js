// @ts-check
// Specs for the Cloud view (/cloud): provider, region, zone, instance type and node pool derived
// from node and volume metadata, with no cloud API and no prices. Written for a demo-mode server,
// whose sample is a hybrid of AWS, Google Cloud, Azure and a self-managed site (19 nodes); same
// contract as the other specs.
const { test, expect } = require("@playwright/test");
const { signIn, apiGet, gotoNav } = require("./helpers");

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

const noOverflow = async (page) => {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over, "horizontal overflow in px").toBeLessThanOrEqual(1);
};

test.describe("cloud view", () => {
  test("is reachable from the Cluster section and shows the multi-cloud sample", async ({ page }) => {
    await gotoNav(page, "cloud");
    await expect(page).toHaveURL(/\/cloud$/);
    await expect(page.getByRole("heading", { name: "Cloud", level: 1 })).toBeVisible();
    await expect(page.getByTestId("cloud-sample")).toContainText("Sample data");
    await expect(page.getByTestId("cloud-stat-providers")).toContainText("3");
    await expect(page.getByTestId("cloud-stat-nodes")).toContainText("19");
    await expect(page.getByTestId("cloud-stat-spot")).toContainText("33.3%");
    const zones = page.getByTestId("cloud-zones-table");
    for (const t of ["AWS", "Google Cloud", "Azure", "Self-managed", "eu-west-1a", "europe-west1-b", "westeurope-2"]) await expect(zones).toContainText(t);
    const pools = page.getByTestId("cloud-pools-table");
    for (const t of ["burst", "general", "userpool", "apps", "batch", "m6i.xlarge"]) await expect(pools).toContainText(t);
    await expect(page.getByTestId("cloud-storage-table")).toContainText("ebs.csi.aws.com");
    await expect(page.getByTestId("cloud-storage-table")).toContainText("pd.csi.storage.gke.io");
    await expect(page.getByTestId("cloud-storage-table")).toContainText("disk.csi.azure.com");
  });

  test("flags workloads that sit in one zone and volume zone hints", async ({ page }) => {
    await page.goto("/cloud");
    const single = page.getByTestId("cloud-single-zone");
    await expect(single.getByTestId("cloud-single-zone-reports-report-worker")).toContainText("No zonal volume pins it");
    await expect(single.getByTestId("cloud-single-zone-search-search-indexer")).toContainText("A volume is in this zone");
    // spread workloads and DaemonSets are not flagged
    await expect(single).not.toContainText("payments-api");
    await expect(single).not.toContainText("log-shipper");
    await single.getByRole("link", { name: "reports/report-worker" }).click();
    await expect(page).toHaveURL(/\/workloads\/reports\/deployment\/report-worker$/);
    await page.goBack();
    const hints = page.getByTestId("cloud-volume-hints");
    await expect(hints.getByTestId("cloud-volume-hint-pvc-analytics-0")).toContainText("A pod runs in another zone");
    await expect(hints.getByTestId("cloud-volume-hint-pvc-legacy-ledger")).toContainText("No node in the volume's zone");
  });

  test("says so when the nodes carry no cloud metadata, instead of drawing empty charts", async ({ page }) => {
    // the demo is always a sample, so answer as a self-managed cluster would
    await page.route("**/api/v1/cloud", (route) =>
      route.fulfill({
        json: {
          available: false, note: "no-cloud-metadata", zoneCount: 0,
          coverage: { nodes: 3, providerId: 3, region: 0, zone: 0, instanceType: 0, pool: 0, capacity: 0 },
          providers: [{ id: "onprem", label: "Self-managed", nodes: 3, readyNodes: 3, regions: 0, zones: 0 }],
          zones: [], pools: [], instanceTypes: [], capacity: { cloudNodes: 0, spot: 0, onDemand: 0, unlabelled: 0, spotPercent: 0 },
          storage: [], singleZone: [], volumeHints: [],
        },
      }),
    );
    await page.goto("/cloud");
    const empty = page.getByTestId("cloud-empty");
    await expect(empty).toContainText("No cloud metadata on these nodes");
    await expect(page.getByTestId("cloud-coverage")).toContainText("Of 3 nodes: 3 with a provider ID, 0 with a zone");
    await expect(page.getByTestId("cloud-sample")).toHaveCount(0);
    await expect(page.locator("[data-testid^='cloud-chart-']")).toHaveCount(0);
    await expect(page.getByTestId("cloud-billing")).toBeVisible();
  });

  test("makes no billing claim and links to Cost", async ({ page }) => {
    await page.goto("/cloud");
    const note = page.getByTestId("cloud-billing");
    await expect(note).toContainText("Prices and bills are not part of this view");
    await expect(note.getByRole("link", { name: "Cost" })).toHaveAttribute("href", "/ops/cost");
    await expect(page.locator("#main-content")).not.toContainText(/\$|USD|per month/);
  });

  test("the API view is derived from metadata only", async ({ page }) => {
    const { status, data: v } = await apiGet(page, "/cloud");
    expect(status).toBe(200);
    expect(v.available).toBe(true);
    expect(v.sample).toBe(true);
    expect(v.providers.map((/** @type {any} */ p) => p.id).sort()).toEqual(["aws", "azure", "gcp", "onprem"]);
    expect(v.capacity.cloudNodes).toBe(15);
  });
});

test.describe("cloud charts are accessible", () => {
  const charts = ["cloud-chart-providers", "cloud-chart-zones", "cloud-chart-capacity", "cloud-chart-instances"];

  test("every chart has a named list, a visible text summary and values as text", async ({ page }) => {
    await page.goto("/cloud");
    for (const id of charts) {
      const chart = page.getByTestId(id);
      await expect(chart.getByRole("list")).toHaveAttribute("aria-label", /\d/);
      await expect(chart.locator(".cg-sub")).toContainText(/\d/);
      expect(await chart.locator(".cg-hb-v").count()).toBeGreaterThan(0);
    }
  });

  test("bars are one tab stop, arrow keys move between them and focus shows a tooltip; Escape closes it", async ({ page }) => {
    await page.goto("/cloud");
    const chart = page.getByTestId("cloud-chart-zones");
    const rows = chart.locator("[data-row]");
    await rows.first().focus();
    await expect(chart.locator(".cg-tip")).toContainText(/nodes: \d+|\d+ nodes/);
    await page.keyboard.press("ArrowDown");
    await expect(rows.nth(1)).toBeFocused();
    await page.keyboard.press("End");
    await expect(rows.last()).toBeFocused();
    await page.keyboard.press("Home");
    await expect(rows.first()).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(chart.locator(".cg-tip")).toHaveCount(0);
    // roving focus: only one row is in the tab order
    expect(await chart.locator("[data-row][tabindex='0']").count()).toBe(1);
  });

  test("flagged rows carry an icon and text, not colour alone", async ({ page }) => {
    await page.goto("/cloud");
    const row = page.getByTestId("cloud-chart-capacity").locator("[data-row]").nth(2);
    await expect(row).toContainText("No capacity label");
    await expect(row.locator("svg")).toHaveCount(1);
  });

  for (const theme of ["light", "dark"]) {
    test(`bar fills keep 3:1 contrast against the card in the ${theme} theme`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem("axiom-theme", t), theme);
      await page.goto("/cloud");
      await expect(page.getByTestId("cloud-chart-zones")).toBeVisible();
      const ratios = await page.evaluate(() => {
        const probe = document.createElement("i");
        document.body.appendChild(probe);
        const rgb = (v) => {
          probe.style.color = v;
          return (getComputedStyle(probe).color.match(/[\d.]+/g) || []).map(Number).slice(0, 3);
        };
        const lum = ([r, g, b]) => {
          const f = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
          return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
        };
        const card = rgb(getComputedStyle(document.querySelector("[data-testid='cloud-chart-zones']")).backgroundColor);
        const out = {};
        for (const k of ["--blue-btn", "--teal", "--amber"]) {
          const a = lum(rgb(`var(${k})`));
          const b = lum(card);
          out[k] = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        }
        probe.remove();
        return out;
      });
      for (const [k, v] of Object.entries(ratios)) expect(v, `${k} on card`).toBeGreaterThanOrEqual(3);
    });
  }
});

test.describe("cloud layout", () => {
  for (const w of [320, 390, 1024]) {
    test(`no sideways scroll at ${w}px, and no table scrolls inside its card`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: 900 });
      await page.goto("/cloud");
      await expect(page.getByTestId("cloud-chart-zones")).toBeVisible();
      await page.waitForTimeout(700);
      await noOverflow(page);
      const clipped = await page.evaluate(() =>
        [...document.querySelectorAll("#main-content table.tbl")]
          .filter((t) => t.offsetParent !== null && t.getBoundingClientRect().width > (t.parentElement?.clientWidth ?? 0) + 1)
          .map((t) => t.closest("[data-testid]")?.getAttribute("data-testid")),
      );
      expect(clipped).toEqual([]);
      const box = await page.getByTestId("cloud-chart-zones").boundingBox();
      expect(box && box.x + box.width).toBeLessThanOrEqual(w + 1);
    });
  }
});
