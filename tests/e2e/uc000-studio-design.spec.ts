/** Issue #37 - Studio look and feel; Issue #47 - repair. Tests carry [#37 RD-NN] / [#47 RD-NN]. */
import { test, expect } from "@playwright/test";
import { prodRows, expectFullContent } from "./discover-content";

test("[#37 RD-01] [#47 RD-03] home page shows Studio tabs in order with Discover active", async ({ page }) => {
  await page.goto("/");
  const tabs = page.getByTestId("studio-tab");
  await expect(tabs).toHaveText(["Discover", "Agents", "Merchants", "Demand", "Customers"]);
  await expect(tabs.nth(0)).toHaveAttribute("aria-current", "page");
  await expect(tabs.nth(1)).not.toHaveAttribute("aria-current", "page");
  await expect(page.getByTestId("entry")).toHaveCount(10);
});

test("[#37 RD-02] [#47 RD-03] Pick buttons use the HelloDrop red and the page uses DM Sans", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("pick").first()).toHaveCSS("background-color", "rgb(249, 58, 37)");
  const family = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
  expect(family).toContain("DM Sans");
});

test("[#37 RD-03] [#47 RD-02] [#47 RD-04] home page proves all 10 Discover entries in full, and Pick names the merchant", async ({ page }) => {
  await page.goto("/");
  await expect(prodRows).toHaveLength(10);
  await expectFullContent(page, prodRows);
  await expect(page.getByTestId("shortlist-status")).toContainText("Needs review");
  await page.getByTestId("pick").nth(1).click();
  await expect(page.getByTestId("shortlist-status")).toContainText(`Picked for a Hunter run: ${prodRows[1][2]}`);
  await expect(page.getByTestId("shortlist-status")).toContainText("Nothing has been contacted or published");
  await expectFullContent(page, prodRows);
});

test("[#47 RD-01] switching tabs keeps Discover's Pick and filters", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("filter-cuisine").selectOption({ index: 1 });
  const cuisine = await page.getByTestId("filter-cuisine").inputValue();
  await page.getByTestId("pick").nth(2).click();
  await expect(page.getByTestId("picked-badge")).toHaveCount(1);
  await page.getByTestId("studio-tab").filter({ hasText: "Agents" }).click();
  await expect(page.getByTestId("coming-soon")).toContainText("Agents");
  await expect(page.getByTestId("shortlist-status")).toBeHidden();
  await page.getByTestId("studio-tab").filter({ hasText: "Discover" }).click();
  await expect(page.getByTestId("coming-soon")).toHaveCount(0);
  await expect(page.getByTestId("shortlist-status")).toContainText(`Picked for a Hunter run: ${prodRows[2][2]}`);
  await expect(page.getByTestId("picked-badge")).toHaveCount(1);
  await expect(page.getByTestId("filter-cuisine")).toHaveValue(cuisine);
});

test("[#47 RD-01] switching tabs keeps run results and the stale state", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("find-merchants").click();
  await expect(page.getByTestId("shortlist-ready")).toBeVisible();
  await page.getByTestId("filter-cuisine").selectOption({ index: 1 });
  await expect(page.getByTestId("stale-notice")).toBeVisible();
  const ready = await page.getByTestId("shortlist-ready").textContent();
  await page.getByTestId("studio-tab").filter({ hasText: "Merchants" }).click();
  await page.getByTestId("studio-tab").filter({ hasText: "Discover" }).click();
  await expect(page.getByTestId("shortlist-ready")).toHaveText(ready!);
  await expect(page.getByTestId("stale-notice")).toBeVisible();
});

test("[#37 RD-04] [#47 RD-03] non-Discover tabs show a coming-soon state", async ({ page }) => {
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

test("[#37 RD-05] [#47 RD-05] 375px: single column, no horizontal overflow, 44px tap targets", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile-chromium", "phone-only check");
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  const lefts = await page.getByTestId("entry").evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().left)));
  expect(new Set(lefts).size).toBe(1);
  const targets = page.locator("a, button, input, select, textarea");
  const n = await targets.count();
  expect(await page.locator("input, select").count()).toBeGreaterThan(0);
  for (let i = 0; i < n; i++) {
    const b = (await targets.nth(i).boundingBox())!;
    expect(b.height, `target ${i} height`).toBeGreaterThanOrEqual(44);
    expect(b.width, `target ${i} width`).toBeGreaterThanOrEqual(44);
  }
});
