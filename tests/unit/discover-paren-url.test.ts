import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadShortlist, parseFacts, parseShortlist } from "../../lib/discover/shortlist-file";

const paren = "https://example.com/menu_(dinner)";
const ok = "https://example.com/x";
const row =
  `| 1 | Spice | Indian | 4.0 ([source](${ok})) | 120 ([source](${ok})) | Yes: pickup ([source](${paren})) | Closed Mondays ([source](${paren})) | Busy ([source](${paren})); loved ([source](${ok})) |`;

describe("Discover parser: parenthesized URLs", () => {
  it("[#33 RD-01] a source URL with balanced parentheses is kept whole", () => {
    const f = parseFacts(`Menu ([source](${paren}))`);
    assert.equal(f.length, 1);
    assert.equal(f[0].url, paren);
  });
  it("[#33 RD-02] no stray ) is rendered as an uncited fact", () => {
    const f = parseFacts(`Menu ([source](${paren})); Hours ([source](${ok}))`);
    assert.equal(f.length, 2);
    assert.ok(f.every((x) => x.url !== null && x.text !== ")" && !x.text.includes(")")));
  });
  it("[#33 RD-03] a row with a parenthesized URL parses with no shifting", () => {
    const e = parseShortlist(row).entries[0];
    assert.equal(e.name, "Spice");
    assert.equal(e.cuisine, "Indian");
    assert.equal(e.rating.text, "4.0");
    assert.equal(e.reviews.text, "120");
    assert.equal(e.takeoutFit, "Yes");
    assert.equal(e.takeoutEvidence[0].url, paren);
    assert.equal(e.redFlags.length, 1);
    assert.equal(e.redFlags[0].text, "Closed Mondays");
    assert.deepEqual(e.reasons.map((r) => r.text), ["Busy", "loved"]);
  });
  it("[#33 RD-04] the current shortlist file still yields its 10 entries unchanged", () => {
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
