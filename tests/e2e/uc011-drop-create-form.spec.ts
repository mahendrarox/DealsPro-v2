/** Issue #75 - Drop create form (UC-011-013, UC-020, UC-205, UC-206). Tests carry [#75 RD-NN]. */
import { test, expect, type Page } from "@playwright/test";

async function fill(page: Page, serves = "4") {
  await page.getByTestId("f-restaurant").fill("Spice House");
  await page.getByTestId("f-dish").fill("Biryani Feast");
  await page.getByTestId("f-description").fill("Family biryani");
  await page.getByTestId("f-portion").fill("2 lb rice, 1 lb curry");
  await page.getByTestId("f-serves").selectOption(serves);
}

test.beforeEach(async ({ page }) => {
  await page.goto("/drops");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test("[#75 RD-01] [#75 RD-05] saving creates an unpublished draft", async ({ page }) => {
  await fill(page);
  await page.getByTestId("save-draft").click();
  await expect(page.getByTestId("drop-card")).toHaveCount(1);
  await expect(page.getByTestId("drop-card")).toContainText("Unpublished draft");
});

test("[#75 RD-02] cannot save without dish, description, portion", async ({ page }) => {
  await page.getByTestId("f-restaurant").fill("Spice House");
  await page.getByTestId("f-serves").selectOption("2");
  await page.getByTestId("save-draft").click();
  await expect(page.getByTestId("drop-card")).toHaveCount(0);
  await expect(page.getByTestId("form-error")).toHaveCount(3);
});

test("[#75 RD-03] only Bundle with serves 2,3,4,5,6+ is offered", async ({ page }) => {
  await expect(page.getByTestId("f-type").locator("option")).toHaveText(["Bundle"]);
  await expect(page.getByTestId("f-serves").locator("option")).toHaveText(["Choose…", "2", "3", "4", "5", "6+"]);
  await page.getByTestId("save-draft").click();
  await expect(page.getByTestId("drop-card")).toHaveCount(0);
});

test("[#75 RD-04] serving shows on card, review, customer page and hero pill; no BUNDLE badge", async ({ page }) => {
  await fill(page, "6+");
  await page.getByTestId("save-draft").click();
  await expect(page.getByTestId("card-serving")).toHaveText("Bundle · Serves 6+");
  await expect(page.getByTestId("drop-card").getByTestId("serves-pill")).toHaveText("Bundle · Serves 6+");
  await expect(page.getByTestId("review-serving")).toHaveText("Bundle · Serves 6+");
  await expect(page.getByText("BUNDLE", { exact: true })).toHaveCount(0);
  await page.getByTestId("open-customer").click();
  await expect(page.getByTestId("customer-serving")).toHaveText("Bundle · Serves 6+");
  await expect(page.getByTestId("serves-pill")).toHaveText("Bundle · Serves 6+");
});

test("[#75 RD-05] changing portion or serves after confirmation voids it", async ({ page }) => {
  await fill(page);
  await page.getByTestId("save-draft").click();
  await page.getByTestId("confirm").click();
  await expect(page.getByTestId("confirmation-state")).toHaveText("Restaurant confirmed");
  await page.getByTestId("e-serves").selectOption("5");
  await expect(page.getByTestId("confirmation-state")).toContainText("voided");
  await page.getByTestId("confirm").click();
  await page.getByTestId("e-portion").fill("3 lb");
  await expect(page.getByTestId("confirmation-state")).toContainText("voided");
});

test("[#75 RD-06] the Drop record is pickup at launch", async ({ page }) => {
  await fill(page);
  await page.getByTestId("save-draft").click();
  await expect(page.getByTestId("review-fulfillment")).toHaveText("Fulfillment: pickup");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("hellodrop.drops.v1")!)[0].fulfillment_mode)).toBe("pickup");
});
