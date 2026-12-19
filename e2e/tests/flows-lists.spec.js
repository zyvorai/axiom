// @ts-check
// Functional specs for the list and shell behaviour added in the second UI pass: sortable, filterable
// tables with a sticky header and a remembered density, copy buttons, empty-state actions, the
// command palette's Recent group and quick actions with an Undo toast, and the namespace scope that
// moves into the menu below 1180px. Same contract as the other flows-*.spec.js; written for a
// demo-mode server (31 pods, 3 nodes, a long Timeline).
const { test, expect } = require("@playwright/test");
const { signIn, track, apiGet, apiSend, toastText } = require("./helpers");

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

const palette = (page) => page.getByTestId("command-palette");
const openPalette = async (page) => {
  // the shortcut is registered once the shell has mounted after a (re)load
  await expect(page.getByTestId("global-nav")).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.keyboard.press(process.platform === "darwin" ? "Meta+k" : "Control+k");
  await expect(palette(page)).toBeVisible();
};
const cells = (page, col) => page.locator("tbody tr:not([hidden])").evaluateAll((rows, i) => rows.map((r) => /** @type {HTMLTableRowElement} */ (r).cells[i].innerText.trim()), col);
const ipNum = (s) => s.split(".").reduce((a, o) => a * 256 + Number(o), 0);

test.describe("long tables", () => {
  test("a column header sorts numerically (IP) and by age, both ways, with aria-sort", async ({ page }) => {
    await page.goto("/pods");
    const ip = page.locator("th", { hasText: "IP" });
    await expect(ip).toHaveAttribute("aria-sort", "none");
    await ip.click();
    await expect(ip).toHaveAttribute("aria-sort", "ascending");
    const asc = (await cells(page, 7)).map(ipNum);
    expect(asc.length).toBeGreaterThan(8);
    expect(asc).toEqual([...asc].sort((a, b) => a - b));
    await ip.press("Enter"); // keyboard operable
    await expect(ip).toHaveAttribute("aria-sort", "descending");
    const desc = (await cells(page, 7)).map(ipNum);
    expect(desc).toEqual([...desc].sort((a, b) => b - a));

    const age = page.locator("th", { hasText: "Age" });
    await age.click();
    const days = (await cells(page, 8)).map((s) => parseInt(s, 10));
    expect(days).toEqual([...days].sort((a, b) => a - b));
  });

  test("the header sticks under the 48px top bar while the page scrolls", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/pods");
    await expect(page.locator("tbody tr").first()).toBeVisible();
    await page.mouse.wheel(0, 700);
    await page.waitForTimeout(300);
    const top = await page.locator("thead th").nth(1).evaluate((el) => el.getBoundingClientRect().top);
    expect(top).toBeGreaterThanOrEqual(47);
    expect(top).toBeLessThanOrEqual(50);
  });

  test("density toggle compacts rows and is remembered across a reload", async ({ page }) => {
    await page.goto("/pods");
    const row = page.locator("tbody tr").first();
    const before = (await row.boundingBox())?.height ?? 0;
    await page.getByTestId("density-compact").click();
    await expect(page.locator("html")).toHaveAttribute("data-density", "compact");
    const after = (await row.boundingBox())?.height ?? 0;
    expect(after).toBeLessThan(before);
    expect(await page.evaluate(() => localStorage.getItem("axiom-density"))).toBe("compact");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-density", "compact");
    await expect(page.getByTestId("density-compact")).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("density-comfortable").click();
    await expect(page.locator("html")).toHaveAttribute("data-density", "comfortable");
  });

  test("a list without its own search box gets a row filter (Timeline)", async ({ page }) => {
    await page.goto("/timeline");
    const filter = page.getByTestId("table-filter");
    await expect(filter).toBeVisible();
    const total = await page.locator("tbody tr").count();
    expect(total).toBeGreaterThanOrEqual(8);
    const first = (await page.locator("tbody tr").first().innerText()).split(/\s+/).find((w) => w.length > 3) || "";
    await filter.fill(first);
    await expect(page.getByTestId("table-count")).toContainText(`of ${total} rows`);
    expect(await page.locator("tbody tr:not([hidden])").count()).toBeLessThan(total + 1);
    await filter.fill("no-such-row-anywhere-xyz");
    await expect(page.getByTestId("table-count")).toHaveText("No rows match");
    await expect(page.locator("tbody tr:not([hidden])")).toHaveCount(0);
    await filter.fill("");
    await expect(page.locator("tbody tr:not([hidden])")).toHaveCount(total);
  });
});

test.describe("copy buttons and empty states", () => {
  test("a pod IP copies and confirms, and a detail header copies the resource name", async ({ page }) => {
    await page.goto("/pods");
    const row = page.locator("tbody tr").first();
    await row.hover();
    const btn = row.getByTestId("copy-button");
    await expect(btn).toBeVisible();
    await expect(btn).toHaveAttribute("aria-label", /^Copy 10\./);
    await btn.click();
    await expect(btn).toHaveAttribute("aria-label", /^Copied 10\./);
    await page.goto("/vms/default/edge-api-vm");
    await page.locator(".detail-head").hover();
    await expect(page.locator(".detail-head").getByTestId("copy-button")).toHaveAttribute("aria-label", "Copy edge-api-vm");
  });

  test("an empty search offers Clear search, which brings the rows back", async ({ page }) => {
    await page.goto("/pods");
    await page.getByRole("textbox", { name: /search pod name/i }).fill("zzz-no-such-pod");
    await expect(page.getByText("No pods match the current filters.")).toBeVisible();
    await page.getByRole("button", { name: "Clear search" }).click();
    await expect(page.locator("tbody tr").first()).toContainText("-0");
    expect(await page.locator("tbody tr").count()).toBeGreaterThan(8);
  });

  test("hero and page titles stay at or under 30px (Overview, Getting started)", async ({ page }) => {
    for (const path of ["/overview", "/getting-started"]) {
      await page.goto(path);
      await expect(page.locator("main h1").first()).toBeVisible();
      await page.waitForTimeout(300);
      const size = await page.locator("main h1").first().evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
      expect(size).toBeLessThanOrEqual(30);
    }
  });
});

test.describe("command palette", () => {
  test("Recent lists the pages just visited", async ({ page }) => {
    await page.goto("/nodes");
    await expect(page.getByRole("heading", { name: "Nodes", level: 1 })).toBeVisible();
    await page.waitForTimeout(900); // the page is recorded once its title has settled
    await page.goto("/events");
    await expect(page.getByRole("heading", { name: "Events", level: 1 })).toBeVisible();
    await openPalette(page);
    const recent = palette(page).getByRole("group", { name: "Recent" });
    await expect(recent).toBeVisible();
    await expect(recent.getByTestId("palette-item-recent-nodes")).toContainText("Nodes");
    await recent.getByTestId("palette-item-recent-nodes").click();
    await expect(page).toHaveURL(/\/nodes$/);
  });

  test("Cordon a node from the palette, then Undo from the toast", async ({ page }) => {
    const t = track(page);
    await page.goto("/overview");
    await openPalette(page);
    await palette(page).getByRole("combobox").fill("cordon node axiom-02");
    await page.getByTestId("palette-item-cordon-axiom-02").click();
    await toastText(page, /axiom-02: cordon requested/i);
    await expect.poll(async () => (await apiGet(page, "/nodes")).data.find((n) => n.name === "axiom-02").status).toBe("SchedulingDisabled");
    await page.locator("[data-sonner-toast]").getByRole("button", { name: "Undo" }).click();
    await toastText(page, /^Undone/);
    await expect.poll(async () => (await apiGet(page, "/nodes")).data.find((n) => n.name === "axiom-02").status).toBe("Ready");
    expect(t.failures()).toEqual([]);
    expect(t.errors).toEqual([]);
  });

  test("Cordon on the Nodes page needs no confirm dialog and can be undone", async ({ page }) => {
    const t = track(page);
    await page.goto("/nodes");
    const tile = page.locator(".tile", { hasText: "axiom-03" });
    await tile.getByRole("button", { name: /^cordon/i }).click();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    await toastText(page, /axiom-03: cordon requested/i);
    await page.locator("[data-sonner-toast]").getByRole("button", { name: "Undo" }).click();
    await expect(tile.getByRole("button", { name: /^cordon/i })).toBeVisible();
    expect((await apiGet(page, "/nodes")).data.find((n) => n.name === "axiom-03").status).toBe("Ready");
    expect(t.failures()).toEqual([]);
  });
});

test.describe("namespace scope below 1180px", () => {
  test("the cluster chip and namespace select live in the menu sheet", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 800 });
    await page.goto("/overview");
    await expect(page.getByTestId("topbar-namespace")).toBeHidden();
    await page.getByTestId("nav-menu-button").click();
    const scope = page.getByTestId("nav-mobile-scope");
    await expect(scope).toBeVisible();
    await scope.getByRole("combobox").selectOption("commerce");
    expect(await page.evaluate(() => localStorage.getItem("axiom-namespace"))).toBe("commerce");
    await scope.getByRole("combobox").selectOption("all");
  });
});
