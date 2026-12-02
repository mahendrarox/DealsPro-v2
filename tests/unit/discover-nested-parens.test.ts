import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadShortlist, parseFacts, parseShortlist } from "../../lib/discover/shortlist-file";

const nested = "https://example.com/menu_(dinner_(special))";
const one = "https://example.com/menu_(dinner)";
const hours = "https://example.com/hours";
const cell = `Menu ([source](${nested})); Hours ([source](${hours}))`;

describe("Discover parser: nested parentheses in source URLs", () => {
  it("[#35 RD-01] a nested-parenthesis URL is kept whole", () => {
    assert.equal(parseFacts(`Menu ([source](${nested}))`)[0].url, nested);
  });
  it("[#35 RD-02] the nested input parses to two separate clean facts", () => {
    assert.deepEqual(parseFacts(cell), [
      { text: "Menu", url: nested },
      { text: "Hours", url: hours },
    ]);
  });
  it("[#35 RD-03] a one-level-parenthesis URL still parses whole", () => {
    assert.equal(parseFacts(`Menu ([source](${one}))`)[0].url, one);
  });
  it("[#35 RD-04] a row with a nested URL parses with no shifting", () => {
    const row = `| 1 | Spice | Indian | 4.0 ([source](${nested})) | 120 ([source](${one})) | Yes: pickup ([source](${hours})) | None found | Loved ([source](${nested})) |`;
    const e = parseShortlist(row).entries[0];
    assert.equal(e.name, "Spice");
    assert.equal(e.cuisine, "Indian");
    assert.deepEqual(e.rating, { text: "4.0", url: nested });
    assert.deepEqual(e.reviews, { text: "120", url: one });
    assert.equal(e.takeoutFit, "Yes");
    assert.deepEqual(e.redFlags, []);
    assert.deepEqual(e.reasons, [{ text: "Loved", url: nested }]);
  });
  it("[#35 RD-05] the current shortlist file still yields its 10 entries unchanged", () => {
    const file = readFileSync("data/scout/frisco-indian-shortlist.md", "utf8");
    const rows = file.split("\n").filter((l) => /^\| \d+ \|/.test(l));
    const entries = loadShortlist().entries;
    assert.equal(entries.length, 10);
    rows.forEach((r, i) => {
      const c = r.split("|").map((s) => s.trim());
      assert.equal(entries[i].name, c[2]);
      assert.equal(entries[i].rating.text, c[4].split(" ")[0]);
      assert.equal(entries[i].reviews.text, c[5].split(" ")[0]);
    });
  });
});
