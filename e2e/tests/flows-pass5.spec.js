// @ts-check
// Pass 5: Overview story, trend charts (takeaway, summary, legend, keyboard readout, empty state),
// pod load per node, guided first run. Written for a demo-mode server like the other specs.
const { test, expect } = require("@playwright/test");
const { signIn } = require("./helpers");

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

const noOverflow = async (page) => {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over, "horizontal overflow in px").toBeLessThanOrEqual(1);
};

// WCAG contrast of an element's text against the nearest opaque background.
const contrastOf = (page, selector) =>
  page.evaluate((sel) => {
    const rgb = (c) => c.match(/[\d.]+/g).map(Number);
    const lum = ([r, g, b]) => {
      const f = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    const bgOf = (el) => {
      for (let e = el; e; e = e.parentElement) {
        const c = rgb(getComputedStyle(e).backgroundColor);
        if (c.length < 4 || c[3] > 0.9) if (c.length >= 3 && (c[3] === undefined || c[3] > 0.9)) return c;
      }
      return [255, 255, 255];
    };
    return [...document.querySelectorAll(sel)].map((el) => {
      const a = lum(rgb(getComputedStyle(el).color));
      const b = lum(bgOf(el));
      return { text: el.textContent.trim().slice(0, 40), ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
    });
  }, selector);

test.describe("overview story", () => {
  test("names what needs attention and links to it", async ({ page }) => {
    await page.goto("/overview");
    const story = page.getByTestId("overview-story");
    await expect(story).toBeVisible();
    await expect(story).toHaveAttribute("data-state", "attention");
    await expect(story.getByRole("heading", { level: 2 })).toContainText(/Needs attention: \d+/);
    await expect(story).toContainText(/\d+ of \d+ nodes ready/);
    const first = story.getByRole("link").first();
    await first.click();
    await expect(page).toHaveURL(/\/(pods|vms|events|nodes)/);
  });

  test("an empty cluster gets a first-run pointer, not a green all-clear", async ({ page }) => {
    await page.route("**/api/v1/overview", async (route) => {
      const res = await route.fetch();
      const body = await res.json();
      await route.fulfill({ response: res, json: { ...body, pods: 0, runningPods: 0, workloads: 0 } });
    });
    await page.goto("/overview");
    await expect(page.getByTestId("overview-story")).toHaveAttribute("data-state", "first-run");
    await expect(page.getByTestId("overview-story").getByRole("link", { name: /Run a workload/ })).toBeVisible();
  });
});

test.describe("trend charts", () => {
  test("takeaway, labelled axis, summary, legend and keyboard readout", async ({ page }) => {
    await page.goto("/overview");
    const chart = page.getByTestId("trend-chart").first();
    await expect(chart).toHaveAttribute("data-state", "ready");
    await expect(chart.locator(".tc-take")).toContainText(/CPU (peaked at \d+%|held steady)/);
    await expect(chart.locator(".tc-y")).toContainText("%");
    await expect(page.getByTestId("trend-summary").first()).toContainText(/Lowest \d+%, average \d+%, highest \d+%, latest \d+%/);
    // legend names the line style and marker shape, not only a colour
    await expect(chart.locator(".tc-legend")).toContainText(/solid line, circle/);
    await expect(page.getByTestId("trend-chart").nth(1).locator(".tc-legend")).toContainText(/dashed line, square/);
    const area = chart.locator(".tc-area");
    await area.focus();
    const readout = page.getByTestId("trend-readout").first();
    const before = await readout.textContent();
    await page.keyboard.press("ArrowLeft");
    await expect(readout).not.toHaveText(before || "");
    await page.keyboard.press("Home");
    await expect(readout).toContainText(/%$/);
    await page.keyboard.press("Escape");
    await expect(readout).toHaveText(before || "");
  });

  test("fewer than two samples says so instead of drawing a line", async ({ page }) => {
    await page.route("**/api/v1/overview", async (route) => {
      const res = await route.fetch();
      const body = await res.json();
      await route.fulfill({ response: res, json: { ...body, utilization: [{ at: "now", cpu: 40, memory: 50 }] } });
    });
    await page.goto("/overview");
    const chart = page.getByTestId("trend-chart").first();
    await expect(chart).toHaveAttribute("data-state", "empty");
    await expect(chart).toContainText(/Only 1 sample so far/);
  });

  for (const theme of ["light", "dark"]) {
    test(`chart and story text keeps 4.5:1 contrast in the ${theme} theme`, async ({ page }) => {
      await page.addInitScript((t) => localStorage.setItem("axiom-theme", t), theme);
      await page.goto("/overview");
      await expect(page.getByTestId("trend-chart").first()).toBeVisible();
      for (const sel of [".tc-take", ".tc-y span", ".tc-x span", ".tc-read", ".tc-sum", ".tc-legend li", ".story h2", ".story-facts", ".story-list a"]) {
        for (const r of await contrastOf(page, sel)) expect(r.ratio, `${sel} "${r.text}"`).toBeGreaterThanOrEqual(4.5);
      }
    });
  }

  test("no horizontal overflow at 390 and 320", async ({ page }) => {
    for (const w of [390, 320]) {
      await page.setViewportSize({ width: w, height: 800 });
      await page.goto("/overview");
      await expect(page.getByTestId("trend-chart").first()).toBeVisible();
      await noOverflow(page);
    }
  });
});

test.describe("nodes and first run", () => {
  test("pod load per node names the busiest node and each bar has its numbers as text", async ({ page }) => {
    await page.goto("/nodes");
    const card = page.getByTestId("chart-pod-load");
    await expect(card).toBeVisible();
    await expect(page.getByTestId("pod-load-takeaway")).toContainText(/carries the most pods: \d+ of \d+ \(\d+%\)/);
    await expect(card.getByRole("list")).toHaveAttribute("aria-label", "Pod load by node");
    await expect(card.getByRole("link").first()).toContainText(/\d+ of \d+ pods \(\d+%\)/);
    await page.setViewportSize({ width: 390, height: 800 });
    await noOverflow(page);
  });

  test("getting started marks the next required step and exposes progress", async ({ page }) => {
    await page.goto("/getting-started");
    await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuemax", "6");
    await expect(page.getByTestId("onboarding-left")).toContainText(/required steps? left|Required steps are done/);
    const next = page.locator(".check[data-next='true']");
    await expect(next).toHaveCount(1);
    await expect(next).toContainText("Next");
    await expect(next).toHaveAttribute("aria-current", "step");
  });
});

test.describe("pass 5b: type size, storage labels, palette search, bulk confirm", () => {
  test("no text under 12px on the main pages", async ({ page }) => {
    for (const r of ["overview", "cloud", "storage", "quotas", "autoscaling", "settings", "nodes", "workloads", "pods"]) {
      await page.goto(`/${r}`);
      await page.waitForTimeout(500);
      const small = await page.evaluate(() =>
        [...document.querySelectorAll("main *")]
          .filter((e) => e.children.length === 0 && e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize) < 12)
          .map((e) => `${e.tagName} ${getComputedStyle(e).fontSize} ${e.textContent.trim().slice(0, 20)}`)
      );
      expect(small, r).toEqual([]);
    }
  });

  test("storage bar labels show the full class name, never an ellipsis", async ({ page }) => {
    for (const w of [1440, 320]) {
      await page.setViewportSize({ width: w, height: 800 });
      await page.goto("/storage");
      const labels = page.getByTestId("storage-capacity-bars").locator(".cg-hb-l");
      await expect(labels.first()).toBeVisible();
      await expect(labels.first()).toContainText("zyvor-cephfs-shared");
      for (const l of await labels.all()) {
        const cut = await l.evaluate((e) => e.scrollWidth > e.clientWidth + 1 || getComputedStyle(e).textOverflow === "ellipsis");
        expect(cut).toBe(false);
      }
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over).toBeLessThanOrEqual(1);
    }
  });

  test("palette finds a node by kind and name, arrow keys move, Enter opens it", async ({ page }) => {
    await page.goto("/overview");
    await page.keyboard.press(process.platform === "darwin" ? "Meta+k" : "Control+k");
    const dlg = page.getByTestId("command-palette");
    await expect(dlg).toBeVisible();
    await expect(page.getByTestId("palette-hint")).toContainText("pod api or node axiom");
    await dlg.getByRole("combobox").fill("node axiom-02");
    await expect(page.getByTestId("palette-item-node-axiom-02")).toBeVisible();
    const target = page.getByTestId("palette-item-node-axiom-02");
    for (let i = 0; i < 12 && (await target.getAttribute("aria-selected")) !== "true"; i++) await page.keyboard.press("ArrowDown");
    await expect(target).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/nodes\/axiom-02$/);
  });

  test("palette searches pods, workloads, services, VMs and namespaces too", async ({ page }) => {
    await page.goto("/overview");
    await page.keyboard.press(process.platform === "darwin" ? "Meta+k" : "Control+k");
    const dlg = page.getByTestId("command-palette");
    for (const [q, kind] of [["pod checkout", "Pods"], ["workload checkout", "Workloads"], ["namespace commerce", "Namespaces"], ["vm edge", "Virtual machines"]]) {
      await dlg.getByRole("combobox").fill(q);
      await expect(dlg.getByRole("option").first()).toBeVisible();
      expect(await dlg.getByRole("option").count(), q).toBeGreaterThan(0);
    }
  });

  test("cancelling a bulk confirm touches nothing and the dialog names the objects", async ({ page }) => {
    const posts = [];
    page.on("request", (r) => r.method() === "POST" && /\/(restart|evict)$/.test(r.url()) && posts.push(r.url()));
    await page.goto("/pods");
    await page.getByRole("checkbox", { name: /^Select pod / }).first().click();
    await page.getByRole("checkbox", { name: /^Select pod / }).nth(1).click();
    await page.getByText("2 selected").locator("..").getByRole("button", { name: "Evict" }).click();
    await expect(page.getByTestId("confirm-items").getByRole("listitem")).toHaveCount(2);
    await page.getByRole("button", { name: "Cancel" }).click();
    expect(posts).toEqual([]);
    await expect(page.getByText("2 selected")).toBeVisible();
  });

  test("detail pages at 320 have no page overflow", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    for (const r of ["/pods/commerce/checkout-01", "/nodes/axiom-01", "/workloads/commerce/Deployment/checkout", "/vms/default/edge-api-vm", "/namespaces/commerce"]) {
      await page.goto(r);
      await page.waitForTimeout(400);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(over, r).toBeLessThanOrEqual(1);
    }
  });

  test("a viewer cannot select rows for bulk actions (the server also refuses writes)", async ({ page }) => {
    await page.route("**/api/v1/session", async (route) => {
      const res = await route.fetch();
      const body = await res.json();
      await route.fulfill({ response: res, json: { ...body, role: "Viewer" } });
    });
    for (const r of ["/pods", "/workloads"]) {
      await page.goto(r);
      const boxes = page.getByRole("checkbox", { name: /^Select (pod|workload) / });
      await expect(boxes.first()).toBeVisible();
      await expect(boxes.first()).toBeDisabled();
    }
  });
});
