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
