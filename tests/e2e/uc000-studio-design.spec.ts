/** Issue #37 - Studio look and feel. Tests carry [#37 RD-NN]. */
import { test, expect } from "@playwright/test";

test("[#37 RD-01] home page shows Studio tabs in order with Discover active", async ({ page }) => {
  await page.goto("/");
  const tabs = page.getByTestId("studio-tab");
  await expect(tabs).toHaveText(["Discover", "Agents", "Merchants", "Demand", "Customers"]);
  await expect(tabs.nth(0)).toHaveAttribute("aria-current", "page");
  await expect(tabs.nth(1)).not.toHaveAttribute("aria-current", "page");
  await expect(page.getByTestId("entry")).toHaveCount(10);
});

test("[#37 RD-02] Pick buttons use the HelloDrop red and the page uses DM Sans", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("pick").first()).toHaveCSS("background-color", "rgb(249, 58, 37)");
  const family = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
  expect(family).toContain("DM Sans");
});

test("[#37 RD-03] Discover keeps all 10 entries in order and Pick updates status", async ({ page }) => {
  await page.goto("/");
  const names = page.getByTestId("entry-name");
  await expect(names).toHaveCount(10);
  const texts = await names.allTextContents();
  texts.forEach((t, i) => expect(t.startsWith(`${i + 1}. `)).toBe(true));
  const first = page.getByTestId("entry").first();
  for (const id of ["entry-cuisine", "entry-rating", "entry-reviews", "entry-takeout-fit"]) {
    await expect(first.getByTestId(id)).toBeVisible();
  }
  await expect(first.getByTestId("evidence").first()).toBeVisible();
  await expect(first.getByTestId("reason").first()).toBeVisible();
  await expect(page.getByTestId("shortlist-status")).toContainText("Needs review");
  await page.getByTestId("pick").nth(1).click();
  await expect(page.getByTestId("shortlist-status")).toContainText("Picked for a Hunter run");
  await expect(page.getByTestId("shortlist-status")).toContainText("Nothing has been contacted or published");
});

test("[#37 RD-04] non-Discover tabs show a coming-soon state", async ({ page }) => {
  await page.goto("/");
  for (const name of ["Agents", "Merchants", "Demand", "Customers"]) {
    await page.getByTestId("studio-tab").filter({ hasText: name }).click();
    await expect(page.getByTestId("coming-soon")).toContainText(name);
    await expect(page.getByTestId("coming-soon")).toContainText("Coming soon");
    await expect(page.getByTestId("studio-nav")).toBeVisible();
  }
  await page.getByTestId("studio-tab").first().click();
  await expect(page.getByTestId("entry")).toHaveCount(10);
});

test("[#37 RD-05] 375px: single column, no horizontal overflow, 44px tap targets", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-chromium", "phone-only check");
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  const lefts = await page.getByTestId("entry").evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().left)));
  expect(new Set(lefts).size).toBe(1);
  const targets = page.locator("a, button");
  const n = await targets.count();
  for (let i = 0; i < n; i++) {
    const b = (await targets.nth(i).boundingBox())!;
    expect(b.height, `target ${i} height`).toBeGreaterThanOrEqual(44);
    expect(b.width, `target ${i} width`).toBeGreaterThanOrEqual(44);
  }
});
