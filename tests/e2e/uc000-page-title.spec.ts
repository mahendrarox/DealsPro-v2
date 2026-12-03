/** Issue #57 - page title rename. Tests carry [#57 RD-NN]. */
import { test, expect } from "@playwright/test";
import { prodRows, expectFullContent } from "./discover-content";

test("[#57 RD-01] the browser tab title is HelloDrop Studio", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("HelloDrop Studio");
});

test("[#57 RD-02] the description metadata is HelloDrop Studio", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", "HelloDrop Studio");
});

test("[#57 RD-03] the visible in-app header still says HelloDrop Studio", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("HelloDrop Studio").first()).toBeVisible();
});

test("[#57 RD-04] no rendered DealsPro text appears on the home page", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("body")).not.toContainText("DealsPro");
});

test("[#57 RD-05] home page still proves all 10 entries and the Studio tabs", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("studio-tab")).toHaveText(["Discover", "Agents", "Merchants", "Demand", "Customers"]);
  await expect(prodRows).toHaveLength(10);
  await expectFullContent(page, prodRows);
});
