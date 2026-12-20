// @ts-check
// Pass 6: scrolling tab strips on phones, honest empty-state titles, the Alerts takeaway, and the
// command-palette readiness marker the other specs now wait for. Demo-mode server.
const { test, expect } = require("@playwright/test");
const { signIn, paletteReady } = require("./helpers");

test.beforeEach(async ({ page }) => {
  await signIn(page);
});

const noOverflow = async (page) => {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over, "horizontal overflow in px").toBeLessThanOrEqual(1);
};

test.describe("tab strips on a phone", () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test("Ops: the strip scrolls inside itself, fades the hidden side, and follows the active tab", async ({ page }) => {
    await page.goto("/ops");
    const strip = page.getByRole("tablist").first();
    await expect(strip).toBeVisible();
    await expect(strip).toHaveAttribute("data-more-end", "");
    await expect(strip).not.toHaveAttribute("data-more-start", "");
    await noOverflow(page);

    await strip.getByRole("tab").last().click();
    // the last tab ends up fully inside the strip, the left side now has hidden tabs
    await expect(strip).toHaveAttribute("data-more-start", "");
    await expect(strip).not.toHaveAttribute("data-more-end", "");
    const inside = await strip.evaluate((el) => {
      const a = el.querySelector('[role="tab"][data-state="active"]');
      const s = el.getBoundingClientRect();
      const r = a.getBoundingClientRect();
      return r.left >= s.left - 1 && r.right <= s.right + 1;
    });
    expect(inside, "active tab fully visible in the strip").toBe(true);
    await noOverflow(page);
  });

  test("Workload detail: same behaviour, still no page-level overflow", async ({ page }) => {
    await page.goto("/workloads/payments/Deployment/payments-api");
    const strip = page.getByRole("tablist").first();
    await expect(strip).toHaveAttribute("data-more-end", "");
    await noOverflow(page);
  });
});

test("an empty list says what is empty, not 'No secrets or certificates'", async ({ page }) => {
  await page.goto("/users");
  const empty = page.locator(".ui-empty").first();
  await expect(empty).toContainText(/No local accounts yet/);
  await expect(empty).not.toContainText("No secrets or certificates");
});

test("Alerts leads with a takeaway count above the chart", async ({ page }) => {
  await page.goto("/alerts");
  const summary = page.getByTestId("alerts-lane-summary");
  await expect(summary).toContainText(/^\d+ warnings? in the last 24 hours/);
  // the number counts event repeats (a x4 event is four warnings), the same way the markers do
  const total = Number((await summary.innerText()).match(/^(\d+)/)?.[1]);
  expect(total).toBeGreaterThan(0);
});

test("the palette marks itself ready once its shortcut listener is attached", async ({ page }) => {
  await page.goto("/overview");
  await paletteReady(page);
  await page.keyboard.press(process.platform === "darwin" ? "Meta+k" : "Control+k");
  await expect(page.getByTestId("command-palette")).toBeVisible();
});
