// @ts-check
// Specs for the fourth UI pass: tables that fit their card (hidden columns + a Columns menu), the
// sticky header on phones, table density in Settings -> Appearance, more copy buttons, and arrow-key
// navigation in the mobile menu sheet. Written for a demo-mode server; same contract as the other
// flows-*.spec.js.
const { test, expect } = require("@playwright/test");
const { signIn, track, apiGet, apiSend, toastText } = require("./helpers");

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

const pageOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
// every table whose container still has to scroll sideways (or clips it)
const clipped = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("#main-content table")]
      .filter((t) => t.offsetParent !== null && t.getBoundingClientRect().width > (t.parentElement?.clientWidth ?? 0) + 1)
      .map((t) => `${t.closest("[aria-label]")?.getAttribute("aria-label") || t.className}: table ${Math.round(t.getBoundingClientRect().width)} in ${t.parentElement?.clientWidth}`),
  );

test.describe("tables fit their card", () => {
  const cases = [
    { w: 390, path: "/pods" },
    { w: 390, path: "/events" },
    { w: 390, path: "/ingresses" },
    { w: 390, path: "/ops/cost" },
    { w: 390, path: "/ops/gitops" },
    { w: 1024, path: "/autoscaling" },
    { w: 1024, path: "/ingresses" },
    { w: 1024, path: "/ops/cost" },
    { w: 1024, path: "/ops/gitops" },
    { w: 1024, path: "/events" },
  ];
  for (const c of cases) {
    test(`${c.path} at ${c.w}px: no table scrolls sideways`, async ({ page }) => {
      await page.setViewportSize({ width: c.w, height: 900 });
      await page.goto(c.path);
      await page.waitForTimeout(900);
      expect(await clipped(page)).toEqual([]);
      expect(await pageOverflow(page)).toBeLessThanOrEqual(1);
    });
  }

  test("no page scrolls sideways at 320, 390, 1024 and 1440", async ({ page }) => {
    test.setTimeout(240000);
    for (const w of [320, 390, 1024, 1440]) {
      await page.setViewportSize({ width: w, height: 900 });
      for (const path of ["/overview", "/pods", "/workloads", "/nodes", "/events", "/ingresses", "/autoscaling", "/ops/cost", "/ops/gitops", "/security", "/settings", "/storage", "/backups"]) {
        await page.goto(path);
        await page.waitForTimeout(500);
        expect(await pageOverflow(page), `${path} at ${w}px`).toBeLessThanOrEqual(1);
      }
    }
  });

  test("the Columns menu shows a hidden column again and the choice survives a reload", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 900 });
    await page.goto("/pods");
    const toggle = page.getByTestId("table-columns");
    await expect(toggle).toBeVisible();
    const before = await page.locator("thead th:visible").count();
    await toggle.click();
    const menu = page.getByTestId("table-columns-menu");
    const unchecked = menu.getByRole("menuitemcheckbox", { checked: false }).first();
    const label = (await unchecked.innerText()).trim();
    await unchecked.click();
    await page.keyboard.press("Escape");
    await expect(page.locator("thead th:visible", { hasText: label })).toHaveCount(1);
    expect(await page.locator("thead th:visible").count()).toBe(before + 1);
    await page.reload();
    await expect(page.locator("thead th:visible", { hasText: label })).toHaveCount(1);
    await page.getByTestId("table-columns").click();
    await page.getByRole("menuitem", { name: "Fit to width" }).click();
    await expect(page.locator("thead th:visible", { hasText: label })).toHaveCount(0);
  });

  test("the sticky header stays under the top bar on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto("/pods");
    await expect(page.locator("tbody tr").first()).toBeVisible();
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(300);
    const top = await page.locator("thead th").first().evaluate((el) => el.getBoundingClientRect().top);
    expect(top).toBeGreaterThan(40);
    expect(top).toBeLessThanOrEqual(52);
  });
});

test.describe("table density in Settings", () => {
  test("Appearance and the table toolbar share one setting", async ({ page }) => {
    await page.goto("/settings");
    const compact = page.getByTestId("settings-density-compact");
    await expect(compact).toBeVisible();
    await expect(page.getByTestId("settings-density-comfortable")).toHaveAttribute("aria-pressed", "true");
    await compact.click();
    await expect(page.locator("html")).toHaveAttribute("data-density", "compact");
    expect(await page.evaluate(() => localStorage.getItem("axiom-density"))).toBe("compact");
    await page.goto("/pods");
    await expect(page.getByTestId("density-compact")).toHaveAttribute("aria-pressed", "true");
    await page.getByTestId("density-comfortable").click();
    await page.goto("/settings");
    await expect(page.getByTestId("settings-density-comfortable")).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => localStorage.getItem("axiom-density"))).toBe("comfortable");
  });
});

test.describe("copy buttons", () => {
  test("pod node and IP; node address; workload image; kubectl; virtctl", async ({ page }) => {
    await page.goto("/pods/commerce/checkout-01");
    const head = page.locator(".detail-head");
    await expect(head).toContainText("checkout-01");
    await head.hover();
    await expect(head.getByRole("button", { name: /^Copy node name/ })).toBeVisible();
    await expect(head.getByRole("button", { name: "Copy pod IP" })).toBeVisible();
    await expect(head.getByRole("button", { name: "Copy kubectl command" })).toBeVisible();
    // (the per-container image button sits in the spec card, which only a live cluster's manifest fills; demo pods have none)

    await page.goto("/nodes/axiom-01");
    await page.locator(".detail-head").hover();
    await expect(page.locator(".detail-head").getByRole("button", { name: "Copy node address" })).toBeVisible();

    await page.goto("/workloads/commerce/Deployment/checkout");
    await page.locator(".detail-head").hover();
    await expect(page.locator(".detail-head").getByRole("button", { name: "Copy image reference" })).toBeVisible();

    await page.goto("/vms/default/edge-api-vm");
    await page.locator(".detail-head").getByRole("button", { name: /console/i }).click();
    await expect(page.getByRole("button", { name: "Copy virtctl command" })).toBeVisible();
  });
});

test.describe("mobile menu sheet", () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test("arrow keys move through sections and links; Home/End; Escape closes and returns focus", async ({ page }) => {
    const opener = page.getByTestId("nav-menu-button");
    await opener.focus();
    await opener.press("Enter");
    const sheet = page.getByTestId("nav-mobile");
    await expect(sheet).toBeVisible();
    await expect(sheet).toHaveAttribute("aria-modal", "true");
    const sections = sheet.locator("[data-mnav-section]");
    // one tab stop in the list
    expect(await sheet.locator("[data-mnav-item][tabindex='0']").count()).toBe(1);
    await sections.first().focus();
    await page.keyboard.press("ArrowDown");
    await expect(sheet.locator("[data-mnav-item]:focus")).toHaveCount(1);
    const second = await sheet.locator("[data-mnav-item]:focus").first().innerText();
    await page.keyboard.press("End");
    const last = await sheet.locator("[data-mnav-item]:focus").first().innerText();
    await page.keyboard.press("Home");
    const first = await sheet.locator("[data-mnav-item]:focus").first().innerText();
    expect(first).not.toBe(last);
    expect(second).toBeTruthy();
    // open/close a section with Right/Left
    const sec = sections.nth(1);
    await sec.focus();
    if ((await sec.getAttribute("aria-expanded")) === "true") await page.keyboard.press("ArrowLeft");
    await expect(sec).toHaveAttribute("aria-expanded", "false");
    await page.keyboard.press("ArrowRight");
    await expect(sec).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("ArrowDown");
    await expect(sheet.locator("a[data-mnav-item]:focus")).toHaveCount(1);
    await page.keyboard.press("ArrowLeft");
    await expect(sec).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(opener).toBeFocused();
  });

  test("collapsing the section that holds the tab stop leaves exactly one tab stop", async ({ page }) => {
    await page.getByTestId("nav-menu-button").click();
    const sheet = page.getByTestId("nav-mobile");
    const section = page.getByTestId("nav-mobile-section-cluster");
    if ((await section.getAttribute("aria-expanded")) !== "true") await section.click();
    await page.getByTestId("nav-link-nodes").focus();
    // collapse without moving focus (a mouse click in Safari does the same)
    await section.evaluate((el) => /** @type {HTMLElement} */ (el).click());
    await expect(section).toHaveAttribute("aria-expanded", "false");
    await expect(sheet.locator("[data-mnav-item][tabindex='0']")).toHaveCount(1);
    await expect(section).toHaveAttribute("tabindex", "0");
  });

  test("Enter on a link navigates and closes the sheet", async ({ page }) => {
    await page.getByTestId("nav-menu-button").click();
    const section = page.getByTestId("nav-mobile-section-cluster");
    if ((await section.getAttribute("aria-expanded")) !== "true") await section.click();
    const link = page.getByTestId("nav-link-nodes");
    await link.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/nodes$/);
    await expect(page.getByTestId("nav-mobile")).toBeHidden();
  });
});

test.describe("edit labels and annotations", () => {
  const toast = (page) => page.locator("[data-sonner-toast]").first();

  test("a workload label: validation, save, system keys locked, Undo", async ({ page }) => {
    const t = track(page);
    const label = `p4-${Date.now() % 100000}`;
    await page.goto("/workloads/payments/Deployment/payments-api");
    const panel = page.getByTestId("metadata-panel");
    await expect(panel).toBeVisible();
    await page.getByTestId("metadata-edit").click();
    const dlg = page.getByTestId("metadata-editor");
    await expect(dlg).toBeVisible();
    await expect(page.getByTestId("metadata-save")).toBeDisabled();

    await page.getByTestId("metadata-add-label").click();
    const rows = dlg.locator("[data-testid^='md-l-key-']");
    const i = (await rows.count()) - 1;
    await page.getByTestId(`md-l-key-${i}`).fill("not a valid key");
    await expect(dlg.getByRole("alert").first()).toContainText(/letters, digits/);
    await expect(page.getByTestId("metadata-save")).toBeDisabled();
    await page.getByTestId(`md-l-key-${i}`).fill(label);
    await page.getByTestId(`md-l-value-${i}`).fill("bad value!");
    await expect(dlg.getByRole("alert").first()).toContainText(/63 characters/);
    await expect(page.getByTestId("metadata-save")).toBeDisabled();
    await page.getByTestId(`md-l-value-${i}`).fill("core");
    await expect(page.getByTestId("metadata-save")).toBeEnabled();
    await expect(page.getByTestId("metadata-pending")).toHaveText("1 pending changes");

    // a key owned by Kubernetes is refused before anything is sent
    await page.getByTestId(`md-l-key-${i}`).fill("kubernetes.io/hostname");
    await expect(dlg.getByRole("alert").first()).toContainText(/Kubernetes or Axiom/);
    await expect(page.getByTestId("metadata-save")).toBeDisabled();
    await page.getByTestId(`md-l-key-${i}`).fill(label);

    await page.getByTestId("metadata-save").click();
    await expect(dlg).toBeHidden();
    await expect(page.getByTestId("metadata-labels")).toContainText(label);
    expect((await apiGet(page, "/resources/payments/Deployment/payments-api")).data.labels[label]).toBe("core");

    await toast(page).getByRole("button", { name: "Undo" }).click();
    await toastText(page, /Undone/i);
    await expect(page.getByTestId("metadata-labels")).not.toContainText(label);
    expect((await apiGet(page, "/resources/payments/Deployment/payments-api")).data.labels[label]).toBeUndefined();
    expect(t.failures()).toEqual([]);
  });

  test("an annotation takes free text, a removed row can be kept again, and the server enforces the rules", async ({ page }) => {
    const key = `example.com/p4-${Date.now() % 100000}`;
    await page.goto("/nodes/axiom-02");
    await page.getByTestId("metadata-edit").click();
    await page.getByTestId("metadata-tab-annotations").click();
    await page.getByTestId("metadata-add-annotation").click();
    const dlg = page.getByTestId("metadata-editor");
    const i = (await dlg.locator("[data-testid^='md-a-key-']").count()) - 1;
    await page.getByTestId(`md-a-key-${i}`).fill(key);
    await page.getByTestId(`md-a-value-${i}`).fill("spaces, ünïcode and https://x/y are fine");
    await expect(page.getByTestId("metadata-save")).toBeEnabled();
    await page.getByTestId("metadata-save").click();
    await expect(dlg).toBeHidden();
    await expect(page.getByTestId("metadata-annotations")).toContainText(key);

    // remove it again in the editor, change mind, then really remove
    await page.getByTestId("metadata-edit").click();
    await page.getByTestId("metadata-tab-annotations").click();
    const idx = await dlg.locator("[data-testid^='md-a-key-']").evaluateAll((els, k) => els.findIndex((e) => /** @type {HTMLInputElement} */ (e).value === k), key);
    await page.getByTestId(`md-a-remove-${idx}`).click();
    await expect(page.getByTestId("metadata-pending")).toHaveText("1 pending changes");
    await dlg.getByRole("button", { name: `Keep ${key}` }).click();
    await expect(page.getByTestId("metadata-pending")).toHaveText("No changes yet");
    await page.getByTestId(`md-a-remove-${idx}`).click();
    await page.getByTestId("metadata-save").click();
    await expect(dlg).toBeHidden();
    await expect(page.getByTestId("metadata-annotations")).not.toContainText(key);

    // the API refuses a reserved key and an invalid label value on its own (400), and is audited by key name
    const bad = await apiSend(page, "PATCH", "/nodes/axiom-02/metadata", { labels: { set: { "kubernetes.io/hostname": "x" } } });
    expect(bad.status).toBe(400);
    const badVal = await apiSend(page, "PATCH", "/nodes/axiom-02/metadata", { labels: { set: { team: "has space" } } });
    expect(badVal.status).toBe(400);
    const audit = await apiGet(page, "/audit"); // GET /api/v1/audit answers a bare array, newest first
    expect(Array.isArray(audit.data)).toBe(true);
    const entry = audit.data.find((a) => a.action === "metadata.patch" && a.target === "Node/axiom-02");
    expect(entry).toBeTruthy();
    expect(entry.detail).toContain(key);
    expect(entry.detail).not.toContain("spaces, ünïcode");
  });

  test("a namespace can be edited too, and the system label is shown locked", async ({ page }) => {
    await page.goto("/namespaces/labs");
    await expect(page.getByTestId("metadata-labels")).toContainText("kubernetes.io/metadata.name");
    await expect(page.getByTestId("metadata-labels").getByRole("img", { name: /read-only/ })).toBeVisible();
    await page.getByTestId("metadata-edit").click();
    const dlg = page.getByTestId("metadata-editor");
    await expect(dlg.locator("[data-locked='true'] input").first()).toHaveAttribute("readonly", "");
    await dlg.getByRole("button", { name: "Cancel" }).click();
    await expect(dlg).toBeHidden();
  });
});
