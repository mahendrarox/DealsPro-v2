import { expect, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

export const tableRows = (path: string) =>
  readFileSync(path, "utf8")
    .split("\n")
    .filter((l) => /^\| \d+ \|/.test(l))
    .map((l) => l.split("|").map((s) => s.trim()));
export const prodRows = tableRows("data/scout/frisco-indian-shortlist.md");

export const urlsOf = (r: string[]) => [...r.join("|").matchAll(/\]\((https?:[^\s]+?)\)\)/g)].map((m) => m[1]);
export const clean = (cell: string) => cell.replace(/\s*\(\[source\]\([^)]*(?:\([^)]*\)[^)]*)*\)\)/g, "").trim();

const CITE = /\s*\(\[source\]\([^)]*(?:\([^)]*\)[^)]*)*\)\)/g;
/** The ordered fact texts of a cell: citations removed, split where a citation ended. */
export const factTexts = (cell: string) =>
  cell.replace(CITE, "\u0000").split(/\u0000\s*;?\s*/).map((t) => t.trim()).filter(Boolean);
/** Full visible text of each element, minus the trailing "source" link label. */
export const shownTexts = async (loc: Locator) =>
  (await loc.allTextContents()).map((t) => t.replace(/\s*(source|\(no source\))\s*$/, "").trim());

/** Asserts every entry's cuisine, rating, reviews, takeout, red flags, reasons and source links. */
export async function expectFullContent(page: Page, rows: string[][] = prodRows) {
  const items = page.getByTestId("entry");
  await expect(items).toHaveCount(rows.length);
  for (const [i, r] of rows.entries()) {
    const li = items.nth(i);
    await expect(li.getByTestId("entry-name")).toHaveText(`${i + 1}. ${r[2]}`);
    await expect(li.getByTestId("entry-cuisine")).toHaveText(r[3]);
    // Exact text, source-link label removed: "118 reviews" must not satisfy "18 reviews".
    expect(await shownTexts(li.getByTestId("entry-rating"))).toEqual([clean(r[4])]);
    expect(await shownTexts(li.getByTestId("entry-reviews"))).toEqual([`${clean(r[5])} reviews`]);
    await expect(li.getByTestId("entry-takeout-fit")).toHaveText(`Takeout fit: ${r[6].split(":")[0].trim()}`);
    // Takeout evidence then red flags share the "evidence" test id, in that order.
    const takeout = factTexts(r[6]).map((t, k) => (k === 0 ? t.replace(/^(yes|no)\s*:?\s*/i, "") : t));
    const flags = clean(r[7]) === "None found" ? [] : factTexts(r[7]);
    expect(await shownTexts(li.getByTestId("evidence"))).toEqual([...takeout, ...flags]);
    await expect(li.getByTestId("no-red-flags")).toHaveCount(flags.length === 0 ? 1 : 0);
    if (flags.length === 0) await expect(li.getByTestId("no-red-flags")).toHaveText("No red flags");
    const reasons = factTexts(r[8]);
    expect(reasons.length).toBeGreaterThan(0);
    expect(await shownTexts(li.getByTestId("reason"))).toEqual(reasons);
    const hrefs = await li.locator("a").evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href));
    expect(hrefs).toEqual(urlsOf(r));
  }
}

