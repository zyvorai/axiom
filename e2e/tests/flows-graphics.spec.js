// @ts-check
// Specs for the dashboard graphics (components/charts/*): they render from real API data, keep an
// accessible name, show a tooltip on keyboard focus, hold up at a 390px phone width and in both
// themes, and the "Works with" strip names only what the product supports. Written for a demo-mode
// server (3 Ready nodes + a GPU node, 31 pods, 24 h of events); same contract as the other specs.
const { test, expect } = require("@playwright/test");
const { signIn } = require("./helpers");

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

const noOverflow = async (page) => {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over, "horizontal overflow in px").toBeLessThanOrEqual(1);
};

test.describe("overview graphics", () => {
  test("pod phases, headroom gauges, restart leaders, namespace heatmap and event lane render with names", async ({ page }) => {
    await page.goto("/overview");
    const glance = page.getByTestId("overview-glance");
    await expect(glance).toBeVisible();

    // pod phases: a labelled bar plus a text legend (not colour alone)
    const phases = page.getByTestId("chart-pod-phases");
    await expect(phases.getByRole("img").first()).toHaveAttribute("aria-label", /\d/);
    await expect(phases).toContainText("Running");

    // gauges: each has an accessible name with the percentage and a state word
    const gauges = page.getByTestId("chart-headroom").getByRole("img");
    await expect(gauges).toHaveCount(4);
    for (const g of await gauges.all()) await expect(g).toHaveAttribute("aria-label", /\d+% full, (OK|High|Critical)/);

    // restart leaders: links to the pod, with the count as text
    const leaders = page.getByTestId("chart-restarts").getByRole("link");
    expect(await leaders.count()).toBeGreaterThan(0);

    // heatmap is a real table with a caption and numbers in its cells
    const heat = page.getByTestId("chart-ns-heatmap").locator("table");
    await expect(heat.locator("caption")).toHaveText("Pods per namespace by phase");
    expect(await heat.locator("tbody tr").count()).toBeGreaterThan(2);

    // event lane: seeded demo history has warnings and normal events
    const lane = page.getByTestId("chart-event-lane");
    expect(await lane.locator(".cg-mark").count()).toBeGreaterThan(3);
  });

  test("heatmap cells and event markers show a tooltip on keyboard focus and Escape closes it", async ({ page }) => {
    await page.goto("/overview");
    const cell = page.getByTestId("chart-ns-heatmap").locator("td[data-cell='0-0']");
    await cell.focus();
    await expect(page.getByTestId("chart-ns-heatmap").locator(".cg-tip")).toContainText(/:\s*\d+/);
    await page.keyboard.press("ArrowRight");
    await expect(page.getByTestId("chart-ns-heatmap").locator("td[data-cell='0-1']")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("chart-ns-heatmap").locator(".cg-tip")).toHaveCount(0);

    const mark = page.getByTestId("chart-event-lane").locator(".cg-mark").first();
    await mark.focus();
    await expect(page.getByTestId("chart-event-lane").locator(".cg-tip")).toContainText(/events: \d+/);
    const next = page.getByTestId("chart-event-lane").locator(".cg-mark").nth(1);
    await page.keyboard.press("ArrowRight");
    await expect(next).toBeFocused();
  });

  test("a phone width has no horizontal overflow and the charts fit their cards", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/overview");
    await expect(page.getByTestId("chart-ns-heatmap")).toBeVisible();
    await noOverflow(page);
    await page.setViewportSize({ width: 320, height: 700 });
    await page.waitForTimeout(200);
    await noOverflow(page);
    const box = await page.getByTestId("chart-event-lane").boundingBox();
    expect(box && box.x + box.width).toBeLessThanOrEqual(321);
  });

  for (const theme of ["light", "dark"]) {
    test(`marks keep 3:1 contrast against the card in the ${theme} theme`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem("axiom-theme", t), theme);
      await page.goto("/overview");
      await expect(page.getByTestId("chart-headroom")).toBeVisible();
      const ratios = await page.evaluate(() => {
        const probe = document.createElement("i");
        document.body.appendChild(probe);
        const rgb = (v) => {
          probe.style.color = v;
          const m = getComputedStyle(probe).color.match(/[\d.]+/g).map(Number);
          return m.slice(0, 3);
        };
        const lum = ([r, g, b]) => {
          const f = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
          return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
        };
        const card = rgb(getComputedStyle(document.querySelector(".dash-card")).backgroundColor);
        const out = {};
        for (const k of ["--green", "--amber", "--red", "--blue-btn"]) {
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

  test("no chart animates on a loop and the gauge needs no motion", async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: "reduce", ignoreHTTPSErrors: true });
    const page = await ctx.newPage();
    await signIn(page);
    await page.goto("/overview");
    await expect(page.getByTestId("chart-headroom")).toBeVisible();
    const looping = await page.evaluate(() =>
      document
        .getAnimations()
        .filter((a) => /** @type {any} */ (a.effect)?.getComputedTiming().iterations === Infinity && /** @type {any} */ (a.effect)?.target?.closest?.("[data-testid='overview-glance']"))
        .length
    );
    expect(looping).toBe(0);
    await ctx.close();
  });
});

test.describe("other pages", () => {
  test("nodes show a CPU sparkline per card with a text summary", async ({ page }) => {
    await page.goto("/nodes");
    const spark = page.getByTestId("node-spark-axiom-01");
    await expect(spark).toBeVisible();
    await expect(spark.getByRole("img")).toHaveAttribute("aria-label", /axiom-01.*low \d+, high \d+, now \d+/);
    await expect(spark).toContainText("3200 m");
  });

  test("storage shows provisioned capacity per class", async ({ page }) => {
    await page.goto("/storage");
    const bars = page.getByTestId("storage-capacity-bars");
    await expect(bars).toBeVisible();
    await expect(bars.getByRole("list")).toHaveAttribute("aria-label", /Provisioned capacity per storage class/);
  });

  test("alerts show the 24 h warning lane", async ({ page }) => {
    await page.goto("/alerts");
    const lane = page.getByTestId("alerts-lane");
    await expect(lane).toBeVisible();
    await expect(lane.getByRole("group")).toHaveAttribute("aria-label", /Event timeline, last 24 hours/);
    expect(await lane.locator(".cg-mark").count()).toBeGreaterThan(1);
  });

  test("ops cost has namespace bars and gitops has a sync strip", async ({ page }) => {
    await page.goto("/ops/cost");
    await expect(page.getByTestId("cost-ns-bars")).toBeVisible();
    await page.goto("/ops/gitops");
    await expect(page.getByTestId("gitops-sync-strip")).toBeVisible();
  });

  test("getting started has the launch scene and no overflow at 390", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/getting-started");
    await expect(page.getByTestId("scene-launch")).toBeVisible();
    await expect(page.getByTestId("scene-launch").locator("svg")).toHaveAttribute("aria-hidden", "true");
    await noOverflow(page);
  });
});

test.describe("works with", () => {
  test("lists only supported technologies as named links with the disclaimer", async ({ page }) => {
    await page.goto("/getting-started");
    const sec = page.getByTestId("works-with");
    await expect(sec).toBeVisible();
    const links = sec.getByRole("link");
    expect(await links.count()).toBeGreaterThanOrEqual(20);
    for (const name of ["Kubernetes", "k3s", "Helm", "Prometheus", "Argo CD", "Flux", "Google Cloud", "AWS", "Azure"])
      await expect(sec.getByRole("link", { name: new RegExp(`^${name}`) })).toBeVisible();
    // technologies Axiom has no integration for stay out
    for (const name of ["Grafana", "Istio", "Datadog", "Okta"]) await expect(sec.getByText(name, { exact: true })).toHaveCount(0);
    await expect(sec).toContainText("Product names and logos belong to their owners; shown to indicate compatibility, no endorsement implied.");
    // logos are decorative, inline and use currentColor; billing sources are labelled as such
    await expect(sec.getByTestId("brand-gcp")).toContainText("billing");
    await expect(sec.getByTestId("brand-kubernetes").locator("svg")).toHaveAttribute("aria-hidden", "true");
    const href = await sec.getByTestId("brand-helm").getAttribute("href");
    expect(href).toMatch(/^https:\/\/github\.com\/zyvorai\/axiom\/blob\/main\/docs\//);
  });

  test("fits a 320px screen without horizontal overflow", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.goto("/getting-started");
    await expect(page.getByTestId("works-with")).toBeVisible();
    await noOverflow(page);
  });
});
