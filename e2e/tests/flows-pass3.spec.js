// @ts-check
// Third UI pass: keyboard navigation of the section panels, pinned and recent pages, the command
// palette's extra actions, the `?` overlay and `g` shortcuts, Undo toasts for scale / rollout pause /
// taints, scale-dialog validation, and the demo's finding links. Demo-mode server, serial.
const { test, expect } = require("@playwright/test");
const { signIn, track, apiGet, apiSend } = require("./helpers");

test.beforeEach(async ({ page }) => {
  await signIn(page);
  // keyboard shortcuts are installed when the shell mounts; wait for the page itself
  await expect(page.getByRole("main")).toBeVisible();
});

const palette = (page) => page.getByTestId("command-palette");
const openPalette = async (page) => {
  await page.keyboard.press(process.platform === "darwin" ? "Meta+k" : "Control+k");
  await expect(palette(page)).toBeVisible();
};
const toast = (page) => page.locator("[data-sonner-toast]");
const tab = (page, id) => page.getByTestId(`nav-section-${id}`);
const focusedTestId = (page) => page.evaluate(() => /** @type {HTMLElement} */ (document.activeElement)?.dataset?.testid || document.activeElement?.getAttribute("href") || "");

test.describe("navigation by keyboard", () => {
  test("roving focus across the tabs, arrows inside the panel, Home/End, Escape", async ({ page }) => {
    const cluster = tab(page, "cluster");
    await cluster.focus();
    // one tab stop in the strip
    expect(await page.locator(".snav-tab[tabindex='0']").count()).toBe(1);
    await page.keyboard.press("ArrowRight");
    await expect(tab(page, "workloads")).toBeFocused();
    await page.keyboard.press("End");
    await expect(page.locator(".snav-tab").last()).toBeFocused();
    await page.keyboard.press("Home");
    await expect(cluster).toBeFocused();
    expect(await cluster.getAttribute("tabindex")).toBe("0");

    // Down opens the panel and lands on its first page
    await page.keyboard.press("ArrowDown");
    await expect(page.getByTestId("nav-panel")).toBeVisible();
    await expect(cluster).toHaveAttribute("aria-expanded", "true");
    const first = await page.evaluate(() => document.activeElement?.getAttribute("href"));
    expect(first).toBeTruthy();
    await page.keyboard.press("ArrowRight");
    const second = await page.evaluate(() => document.activeElement?.getAttribute("href"));
    expect(second).not.toBe(first);
    await page.keyboard.press("End");
    const last = await page.evaluate(() => document.activeElement?.getAttribute("href"));
    await page.keyboard.press("Home");
    expect(await page.evaluate(() => document.activeElement?.getAttribute("href"))).toBe(first);
    expect(last).not.toBe(first);
    await page.keyboard.press("ArrowUp"); // above the first row: back to the tab
    await expect(cluster).toBeFocused();

    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("nav-panel")).toBeHidden();
    await expect(cluster).toBeFocused();
  });

  test("Enter on a page in the panel navigates", async ({ page }) => {
    await tab(page, "cluster").focus();
    await page.keyboard.press("ArrowDown");
    await page.getByTestId("nav-link-nodes").focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/nodes$/);
  });
});

test.describe("pinned and recent pages", () => {
  test("the star pins a page to the top of every panel, and unpins it", async ({ page }) => {
    await page.goto("/pods");
    const pin = page.getByTestId("pin-button");
    await expect(pin).toHaveAttribute("aria-pressed", "false");
    await pin.click();
    await expect(pin).toHaveAttribute("aria-pressed", "true");
    await page.goto("/events");
    await tab(page, "cluster").click();
    const pinned = page.getByTestId("nav-pinned");
    await expect(pinned.getByRole("link", { name: "Pods" })).toBeVisible();
    await page.keyboard.press("Escape");
    // pins survive a reload
    await page.reload();
    await tab(page, "storage").click();
    await expect(page.getByTestId("nav-pinned").getByRole("link", { name: "Pods" })).toBeVisible();
    await page.goto("/pods");
    await page.getByTestId("pin-button").click();
    await tab(page, "storage").click();
    await expect(page.getByTestId("nav-pinned")).toHaveCount(0);
  });

  test("recent pages are listed, without the current page", async ({ page }) => {
    await page.goto("/services");
    await expect(page).toHaveTitle(/Services/);
    await page.waitForTimeout(900); // the shell records a page once its title is set
    await page.goto("/ingresses");
    await page.waitForTimeout(900);
    await tab(page, "config").click();
    const recent = page.getByTestId("nav-recent");
    await expect(recent.getByRole("link", { name: "Services" })).toBeVisible();
    await expect(recent.getByRole("link", { name: "Ingresses" })).toHaveCount(0);
  });
});

test.describe("command palette actions", () => {
  test("Scale opens the dialog; a bad count is explained; Undo restores the replicas", async ({ page }) => {
    const t = track(page);
    const before = (await apiGet(page, "/workloads")).data.find((w) => w.name === "checkout").desired;
    await openPalette(page);
    await palette(page).getByRole("combobox").fill("scale checkout");
    await page.getByTestId("palette-item-scale-checkout").click();
    const dlg = page.getByRole("dialog");
    await expect(dlg.getByLabel("Replicas")).toBeVisible();
    await dlg.getByLabel("Replicas").fill("-1");
    await expect(dlg.getByRole("alert")).toContainText("whole number");
    await expect(dlg.getByRole("button", { name: "Scale" })).toBeDisabled();
    await dlg.getByLabel("Replicas").fill(String(before + 1));
    await dlg.getByRole("button", { name: "Scale" }).click();
    await expect(toast(page).filter({ hasText: "scaled" })).toBeVisible();
    await expect.poll(async () => (await apiGet(page, "/workloads")).data.find((w) => w.name === "checkout").desired).toBe(before + 1);
    await toast(page).getByRole("button", { name: "Undo" }).click();
    await expect.poll(async () => (await apiGet(page, "/workloads")).data.find((w) => w.name === "checkout").desired).toBe(before);
    expect(t.failures()).toEqual([]);
  });

  test("Delete goes through the confirm dialog that names the object; cancelling deletes nothing", async ({ page }) => {
    await openPalette(page);
    await palette(page).getByRole("combobox").fill("delete workload redis");
    await page.getByTestId("palette-item-delete-redis").click();
    const dlg = page.getByRole("alertdialog");
    await expect(dlg).toContainText("redis");
    await expect(dlg).toContainText("data");
    await expect(dlg).toContainText("cannot be undone");
    await dlg.getByRole("button", { name: "Cancel" }).click();
    await expect(dlg).toBeHidden();
    expect((await apiGet(page, "/workloads")).data.some((w) => w.name === "redis")).toBe(true);
  });

  test("copy kubectl command (on a resource page only), pin, density and namespace", async ({ page }) => {
    await page.goto("/nodes/axiom-01");
    await expect(page.getByRole("heading", { level: 1, name: /axiom-01/ })).toBeVisible();
    await openPalette(page);
    await page.getByTestId("palette-item-kubectl").click();
    await expect(toast(page).filter({ hasText: "kubectl" })).toBeVisible();
    await expect(toast(page)).toContainText("kubectl get node axiom-01 -o yaml");

    await openPalette(page);
    await page.getByTestId("palette-item-pin").click();
    await expect(page.getByTestId("pin-button")).toHaveAttribute("aria-pressed", "true");
    await openPalette(page);
    await page.getByTestId("palette-item-pin").click();
    await expect(page.getByTestId("pin-button")).toHaveAttribute("aria-pressed", "false");

    await openPalette(page);
    await page.getByTestId("palette-item-density").click();
    await expect(page.locator("html")).toHaveAttribute("data-density", "compact");
    await openPalette(page);
    await page.getByTestId("palette-item-density").click();
    await expect(page.locator("html")).toHaveAttribute("data-density", "comfortable");

    await openPalette(page);
    await palette(page).getByRole("combobox").fill("switch namespace payments");
    await page.getByTestId("palette-item-namespace-payments").click();
    expect(await page.evaluate(() => localStorage.getItem("axiom-namespace"))).toBe("payments");
    await openPalette(page);
    await page.getByTestId("palette-item-namespace-all").click();
    expect(await page.evaluate(() => localStorage.getItem("axiom-namespace"))).toBe("all");

    await page.goto("/pods");
    await openPalette(page);
    await expect(page.getByTestId("palette-item-kubectl")).toHaveCount(0);
  });

  test("keyboard hints show in the palette footer and next to go-to shortcuts", async ({ page }) => {
    await openPalette(page);
    await expect(page.getByTestId("palette-hints")).toContainText("select");
    await expect(page.getByTestId("palette-item-pods")).toContainText("g p");
  });
});

test.describe("shortcuts", () => {
  test("? opens the overlay, g then a letter goes to a page, typing is ignored", async ({ page }) => {
    await page.keyboard.press("?");
    const dlg = page.getByTestId("shortcuts-dialog");
    await expect(dlg).toBeVisible();
    await expect(dlg).toContainText("Go to Services");
    await page.keyboard.press("Escape");
    await expect(dlg).toBeHidden();
    await page.keyboard.press("g");
    await page.keyboard.press("s");
    await expect(page).toHaveURL(/\/services$/);
    await page.keyboard.press("g");
    await page.keyboard.press("d");
    await expect(page).toHaveURL(/\/nodes$/);

    await page.goto("/pods");
    const search = page.locator("[data-search-input]").first();
    await search.focus();
    await page.keyboard.type("gs");
    await expect(page).toHaveURL(/\/pods/);
    await expect(search).toHaveValue("gs");
  });
});

test.describe("undo for cheap reversible actions", () => {
  test("adding and removing a node taint both offer Undo and need no confirm", async ({ page }) => {
    const t = track(page);
    const taints = async () => (await apiGet(page, "/nodes/gpu-01")).data?.taints?.length ?? 0;
    await page.goto("/nodes/gpu-01");
    const start = await taints();
    await page.getByRole("tab", { name: /Taints/ }).click();
    const add = page.getByRole("button", { name: "Add", exact: true });
    await expect(add).toBeDisabled();
    await expect(page.getByText("A taint needs a key")).toBeVisible();
    const key = `e2e-${Date.now() % 100000}`;
    await page.getByLabel("Key").fill(key);
    await add.click();
    await expect.poll(taints).toBe(start + 1);
    await toast(page).getByRole("button", { name: "Undo" }).click();
    await expect.poll(taints).toBe(start);

    await page.getByLabel("Key").fill(key);
    await add.click();
    await expect.poll(taints).toBe(start + 1);
    await page.getByRole("button", { name: `Remove taint ${key}` }).click();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    await expect.poll(taints).toBe(start);
    await toast(page).filter({ hasText: "removed" }).getByRole("button", { name: "Undo" }).click();
    await expect.poll(taints).toBe(start + 1);
    await apiSend(page, "DELETE", `/nodes/gpu-01/taints/${key}?effect=NoSchedule`);
    expect(t.failures()).toEqual([]);
  });

  test("pausing a rollout offers Undo that resumes it", async ({ page }) => {
    await page.goto("/workloads");
    await page.getByRole("button", { name: "Actions for checkout" }).click();
    await page.getByRole("menuitem", { name: "Rollout…" }).click();
    const dlg = page.getByRole("dialog");
    await dlg.getByRole("button", { name: "pause", exact: true }).click();
    await expect.poll(async () => (await apiGet(page, "/workloads/commerce/Deployment/checkout/rollout")).data.paused).toBe(true);
    await toast(page).getByRole("button", { name: "Undo" }).click();
    await expect.poll(async () => (await apiGet(page, "/workloads/commerce/Deployment/checkout/rollout")).data.paused).toBe(false);
  });
});

test.describe("demo data", () => {
  test("every namespace an Overview finding links to opens", async ({ page }) => {
    const findings = (await apiGet(page, "/diagnose")).data.findings;
    const namespaces = [...new Set(findings.map((f) => f.namespace).filter(Boolean))];
    const known = (await apiGet(page, "/namespaces")).data.map((n) => n.name);
    for (const ns of namespaces) expect(known).toContain(ns);
    await page.goto("/namespaces/labs");
    await expect(page.getByText("was not found")).toHaveCount(0);
  });
});
