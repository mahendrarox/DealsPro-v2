/** Issue #38 - Discover filters, on-demand run, saved finds. Tests carry [#38 RD-NN]. */
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";

const rows = readFileSync("data/scout/frisco-indian-shortlist.md", "utf8")
  .split("\n")
  .filter((l) => /^\| \d+ \|/.test(l))
  .map((l) => l.split("|").map((s) => s.trim()));
const ratingOf = (r: string[]) => Number(r[4].split(" ")[0]);

test.beforeEach(async ({ page }) => {
  await page.goto("/discover");
});

test("[#38 RD-01] renders every filter control", async ({ page }) => {
  for (const id of [
    "filter-state", "filter-metro", "filter-subcity", "filter-segment", "filter-cuisine",
    "filter-merchant-type", "filter-reviews", "filter-takeout", "filter-exclude-scouted", "find-merchants",
  ]) await expect(page.getByTestId(id)).toBeVisible();
  await expect(page.getByTestId("filter-rating")).toHaveCount(3);
  await expect(page.getByTestId("filter-state")).toHaveValue("Texas");
  await expect(page.getByTestId("filter-subcity").locator("option")).toHaveText(["Frisco", "Prosper", "Plano"]);
  await expect(page.getByTestId("filter-cuisine").locator("option")).toHaveText(
    ["Any cuisine", "Indian", "Pizza", "Thai", "Mexican", "Chinese", "Other"]);
  await expect(page.getByTestId("filter-segment").locator("option").first()).toHaveText("Family hero dish");
});

test("[#38 RD-02] Find merchants shows scanning, then the filtered shortlist at Needs review", async ({ page }) => {
  await page.getByTestId("filter-rating").nth(2).click(); // 4.5+
  await page.getByTestId("find-merchants").click();
  await expect(page.getByTestId("run-status")).toContainText("Scanning");
  await expect(page.getByTestId("run-status")).toContainText("Shortlist ready");
  const want = rows.filter((r) => ratingOf(r) >= 4.5);
  await expect(page.getByTestId("entry")).toHaveCount(want.length);
  expect(want.length).toBeLessThan(rows.length);
  await expect(page.getByTestId("shortlist-status")).toHaveText("Needs review: waiting on your pick.");
  await expect(page.getByTestId("run-status")).toContainText("needs review");
});

test("[#38 RD-03] changing a filter after a run marks the shortlist stale until the next run", async ({ page }) => {
  await expect(page.getByTestId("stale-notice")).toHaveCount(0);
  await page.getByTestId("find-merchants").click();
  await expect(page.getByTestId("shortlist-ready")).toBeVisible();
  await expect(page.getByTestId("stale-notice")).toHaveCount(0);
  await page.getByTestId("filter-takeout").click();
  await expect(page.getByTestId("stale-notice")).toBeVisible();
  await page.getByTestId("find-merchants").click();
  await expect(page.getByTestId("shortlist-ready")).toBeVisible();
  await expect(page.getByTestId("stale-notice")).toHaveCount(0);
});

test("[#38 RD-04] Save this find lists it; tapping it re-applies the filters and re-runs", async ({ page }) => {
  await page.getByTestId("filter-cuisine").selectOption("Pizza");
  await page.getByTestId("save-name").fill("Pizza nights");
  await page.getByTestId("save-find").click();
  await expect(page.getByTestId("saved-find")).toHaveText(["Pizza nights"]);
  await page.getByTestId("filter-cuisine").selectOption("Indian");
  await page.getByTestId("saved-find").click();
  await expect(page.getByTestId("filter-cuisine")).toHaveValue("Pizza");
  await expect(page.getByTestId("run-status")).toContainText("Scanning");
  await expect(page.getByTestId("shortlist-ready")).toContainText("0 matching");
  await expect(page.getByTestId("entry")).toHaveCount(0);
});

test("[#38 RD-05] Shortlist ready names the selected area and the matching count", async ({ page }) => {
  await page.getByTestId("filter-reviews").click();
  await page.getByTestId("find-merchants").click();
  const n = rows.filter((r) => Number(r[5].split(" ")[0].replace(/,/g, "")) >= 100).length;
  await expect(page.getByTestId("shortlist-ready")).toHaveText(
    `Shortlist ready: ${n} matching merchants in Frisco, Dallas-Fort Worth Metroplex, Texas.`);
  await page.getByTestId("filter-subcity").selectOption("Plano");
  await page.getByTestId("find-merchants").click();
  await expect(page.getByTestId("shortlist-ready")).toContainText("0 matching merchants in Plano, Dallas-Fort Worth Metroplex, Texas");
});

test("[#38 RD-06] with no filters the content is unchanged, before and after a run", async ({ page }) => {
  const names = async () => page.getByTestId("entry-name").allTextContents();
  const expected = rows.map((r, i) => `${i + 1}. ${r[2]}`);
  expect(await names()).toEqual(expected);
  await expect(page.getByTestId("shortlist-status")).toHaveText("Needs review: waiting on your pick.");
  await expect(page.getByTestId("pick")).toHaveCount(rows.length);
  await page.getByTestId("find-merchants").click();
  await expect(page.getByTestId("shortlist-ready")).toContainText(`${rows.length} matching`);
  expect(await names()).toEqual(expected);
  await page.getByTestId("pick").nth(1).click();
  await expect(page.getByTestId("shortlist-status")).toContainText(`Picked for a Hunter run: ${rows[1][2]}`);
});
