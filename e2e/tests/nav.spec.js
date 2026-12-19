// @ts-check
const { test, expect } = require("@playwright/test");
const { signIn, navLink } = require("./helpers");

// The top-bar navigation (there is no sidebar): section tabs that open a panel of pages,
// and a menu sheet on narrow screens.
test.describe("top-bar navigation", () => {
  test("a section tab opens its panel, marks the current section, and closes on Escape", async ({ page }) => {
    await signIn(page);
    await expect(page.locator("aside")).toHaveCount(0);
    await expect(page.getByTestId("nav-section-cluster")).toHaveAttribute("data-active", "true");

    const tab = page.getByTestId("nav-section-observe");
    await tab.click();
    await expect(tab).toHaveAttribute("aria-expanded", "true");
    const panel = page.getByTestId("nav-panel");
    await expect(panel).toBeVisible();
    await expect(panel.getByTestId("nav-link-events")).toBeVisible();
    // sub-links under Ops
    await expect(panel.getByRole("link", { name: "Helm", exact: true })).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(tab).toBeFocused();
  });

  test("picking a page navigates, closes the panel and marks its section", async ({ page }) => {
    await signIn(page);
    await (await navLink(page, "pods")).click();
    await expect(page).toHaveURL(/\/pods$/);
    await expect(page.getByTestId("nav-panel")).toBeHidden();
    await expect(page.getByTestId("nav-section-workloads")).toHaveAttribute("data-active", "true");
    await expect(page.getByTestId("nav-section-cluster")).not.toHaveAttribute("data-active", "true");
  });

  test("a click outside closes the panel", async ({ page }) => {
    await signIn(page);
    await page.getByTestId("nav-section-storage").click();
    await expect(page.getByTestId("nav-panel")).toBeVisible();
    await page.mouse.click(300, 600);
    await expect(page.getByTestId("nav-panel")).toBeHidden();
  });

  test("a detail page keeps its section marked", async ({ page }) => {
    await signIn(page);
    await page.goto("/nodes");
    await expect(page.getByTestId("nav-section-cluster")).toHaveAttribute("data-active", "true");
  });

  test.describe("narrow screen", () => {
    test.use({ viewport: { width: 390, height: 800 } });
    test("the tabs become a menu button that opens a section list", async ({ page }) => {
      await signIn(page);
      await expect(page.getByTestId("nav-section-cluster")).toBeHidden();
      await page.getByTestId("nav-menu-button").click();
      await expect(page.getByTestId("nav-mobile")).toBeVisible();
      await page.getByTestId("nav-mobile-section-workloads").click();
      await page.getByTestId("nav-link-workloads").click();
      await expect(page).toHaveURL(/\/workloads$/);
      await expect(page.getByTestId("nav-mobile")).toBeHidden();
      // no horizontal overflow
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  });
});
