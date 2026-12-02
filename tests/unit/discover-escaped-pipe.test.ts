import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadShortlist, parseShortlist, splitRow } from "../../lib/discover/shortlist-file";

const src = "https://example.com/x";
const row =
  `| 1 | A \\| B | Indian | 4.0 ([source](${src})) | 120 ([source](${src})) | Yes: pickup ([source](${src})) | None found | Busy \\| loved ([source](${src})) |`;

describe("Discover parser: escaped pipes", () => {
  it("[#31 RD-01] rows split only on unescaped pipes", () => {
    assert.equal(splitRow(row).length, 8);
    assert.deepEqual(splitRow("| 1 | a\\|b | c |"), ["1", "a|b", "c"]);
  });
  it("[#31 RD-02] escaped pipes in cell text are unescaped to |", () => {
    const e = parseShortlist(row).entries[0];
    assert.equal(e.name, "A | B");
    assert.equal(e.reasons[0].text, "Busy | loved");
  });
  it("[#31 RD-03] a merchant name with an escaped pipe parses with no shifting", () => {
    const e = parseShortlist(row).entries[0];
    assert.equal(e.rank, 1);
    assert.equal(e.name, "A | B");
    assert.equal(e.cuisine, "Indian");
    assert.equal(e.rating.text, "4.0");
    assert.equal(e.reviews.text, "120");
    assert.equal(e.takeoutFit, "Yes");
    assert.deepEqual(e.redFlags, []);
    assert.equal(e.reasons[0].text, "Busy | loved");
  });
  it("[#31 RD-04] the current shortlist file still yields its 10 entries unchanged", () => {
    const file = readFileSync("data/scout/frisco-indian-shortlist.md", "utf8");
    assert.ok(!file.includes("\\|"), "baseline has no escaped pipes");
    const rows = file.split("\n").filter((l) => /^\| \d+ \|/.test(l));
    const entries = loadShortlist().entries;
    assert.equal(entries.length, 10);
    rows.forEach((r, i) => {
      const c = r.split("|").map((s) => s.trim()); // old behaviour
      assert.equal(entries[i].name, c[2]);
      assert.equal(entries[i].rating.text, c[4].split(" ")[0]);
      assert.equal(entries[i].reviews.text, c[5].split(" ")[0]);
    });
  });
});
