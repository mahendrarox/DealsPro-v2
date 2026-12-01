/**
 * Acceptance tests for the Scout shortlist slice (Issue #23).
 * Tag mapping: RD-01..RD-09 = S-01..S-09 of the Issue; AC-n noted where used.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  buildShortlist, compareEntries, evidenceProblem, renderMarkdown, resolveArea, resolveCuisine,
  CUISINES, type Candidate,
} from "../../lib/scout/shortlist.ts";

const ROOT = resolve(import.meta.dirname, "../..");
const U = (n: string) => `https://example.test/${n}`;
const mk = (name: string, o: Partial<Candidate> & { r?: number; v?: number; t?: boolean } = {}): Candidate => ({
  name, cuisine: "Indian",
  rating: { value: o.r ?? 4, sourceUrl: U(name) },
  reviewVolume: { value: o.v ?? 10, sourceUrl: U(name) },
  takeout: { fit: o.t ?? true, evidence: "lists take-out", sourceUrl: U(name) },
  redFlags: o.redFlags ?? [], pitch: "talk to them",
  ...(o.permanentlyClosed ? { permanentlyClosed: o.permanentlyClosed } : {}),
});
const names = (c: Candidate[], size = 10) => buildShortlist(c, "Indian", size).shortlist.map((e) => e.name);
const flag = { kind: "food-safety" as const, evidence: "5 violations", sourceUrl: U("insp") };

describe("Scout shortlist", () => {
  it("[#23 RD-01] S-01 command takes --area and --cuisine and writes the shortlist file", () => {
    const out = execFileSync("npm", ["run", "-s", "scout:shortlist", "--", "--area", "Frisco", "--cuisine", "Indian"], { cwd: ROOT, encoding: "utf8" });
    assert.match(out, /10 listed/);
    assert.throws(() => execFileSync("npm", ["run", "-s", "scout:shortlist"], { cwd: ROOT, stdio: "pipe" }));
  });

  it("[#23 RD-02] S-02 every entry carries all fields with a source URL per fact", () => {
    const r = buildShortlist(JSON.parse(readFileSync(resolve(ROOT, "data/scout/frisco-indian-candidates.json"), "utf8")), "Indian");
    for (const e of [...r.shortlist, ...r.belowCut]) {
      assert.equal(evidenceProblem(e), null);
      assert.ok(e.name && e.cuisine && e.pitch);
      for (const u of [e.rating.sourceUrl, e.reviewVolume.sourceUrl, e.takeout.sourceUrl, ...e.allFlags.map((f) => f.sourceUrl)])
        assert.match(u, /^https?:\/\//);
    }
    const md = readFileSync(resolve(ROOT, "data/scout/frisco-indian-shortlist.md"), "utf8");
    for (const col of ["Name", "Cuisine", "Rating", "Review volume", "Takeout fit", "Red flags", "Reason to talk"]) assert.match(md, new RegExp(col));
  });

  it("[#23 RD-03] S-03 ordering: flags, takeout, rating, volume, then name", () => {
    const c = [
      mk("Z", { r: 4, v: 5 }), mk("A", { r: 4, v: 5 }),            // tie → alphabetical
      mk("HiVol", { r: 4, v: 50 }), mk("HiRate", { r: 4.5, v: 1 }),
      mk("NoTakeout", { r: 5, v: 99, t: false }),                   // takeout no ranks after takeout yes
      mk("Flagged", { r: 5, v: 99, redFlags: [flag] }),             // flagged last
    ];
    // NoTakeout is itself a red flag (S-04a), so it ties with Flagged on (1)-(4) and (5) orders by name.
    assert.deepEqual(names(c), ["HiRate", "HiVol", "A", "Z", "Flagged", "NoTakeout"]);
  });

  it("[#23 RD-03] S-03 is deterministic regardless of input order [AC-2]", () => {
    const c = [mk("B"), mk("A"), mk("C", { r: 4.4 }), mk("D", { redFlags: [flag] }), mk("E", { t: false })];
    const base = names(c);
    assert.deepEqual(names([...c].reverse()), base);
    assert.deepEqual(names(c), base);
    const a = buildShortlist([mk("A")], "Indian").shortlist[0];
    assert.equal(compareEntries(a, a), 0);
  });

  it("[#23 RD-04] S-04 flagged entries rank last but are still listed with evidence; no-takeout is a flag", () => {
    const r = buildShortlist([mk("Bad", { r: 5, v: 900, redFlags: [flag] }), mk("Ok", { r: 1 }), mk("NT", { t: false, r: 5 })], "Indian");
    assert.deepEqual(r.shortlist.map((e) => e.name), ["Ok", "Bad", "NT"]);
    assert.equal(r.shortlist[1].allFlags[0].evidence, "5 violations");
    assert.equal(r.shortlist[2].allFlags[0].kind, "no-takeout");
  });

  it("[#23 RD-04] S-04 a verified permanently-closed restaurant is excluded entirely [AC-3]", () => {
    const closed = mk("Gone", { r: 5, v: 999, permanentlyClosed: { verified: true, sourceUrl: U("closed") } });
    const r = buildShortlist([closed, mk("Open")], "Indian");
    assert.deepEqual(names([closed, mk("Open")]), ["Open"]);
    assert.equal(r.belowCut.length, 0);
    assert.equal(r.excluded[0].name, "Gone");
    const unverified = mk("Maybe", { permanentlyClosed: { verified: false, sourceUrl: U("c") } });
    assert.deepEqual(names([unverified]), ["Maybe"]);
  });

  it("[#23 RD-05] S-05 negative control: an entry without evidence is rejected [AC-3]", () => {
    const noUrl = mk("NoCite"); noUrl.rating.sourceUrl = "";
    const split = mk("Split"); split.reviewVolume.sourceUrl = U("other-listing");
    const noTakeoutEv = mk("NoTO"); noTakeoutEv.takeout.evidence = "";
    const badFlag = mk("BadFlag", { redFlags: [{ kind: "food-safety", evidence: "x", sourceUrl: "" }] });
    const r = buildShortlist([noUrl, split, noTakeoutEv, badFlag, mk("Good")], "Indian");
    assert.deepEqual(r.shortlist.map((e) => e.name), ["Good"]);
    assert.deepEqual(r.rejected.map((x) => x.name).sort(), ["BadFlag", "NoCite", "NoTO", "Split"]);
  });

  it("[#23 RD-06] S-06 the committed shortlist is the 10-entry Frisco Indian result [AC-1]", () => {
    const md = readFileSync(resolve(ROOT, "data/scout/frisco-indian-shortlist.md"), "utf8");
    const top = md.split("## Shortlist (10)")[1].split("\n## ")[0];
    assert.equal(top.split("\n").filter((l) => /^\| \d+ \|/.test(l)).length, 10);
    assert.match(md, /Red Hot Chilli Pepper/);
    assert.match(md, /Excluded[\s\S]*1947 Indian Vegetarian Cuisine/);
    assert.doesNotMatch(top, /1947 Indian/);
  });

  it("[#23 RD-07] S-07 respects UC-466 cuisine list and UC-195–196 hierarchy", () => {
    assert.deepEqual([...CUISINES], ["Indian", "Pizza", "Thai", "Mexican", "Chinese", "Other"]);
    assert.deepEqual(resolveArea("frisco"), { state: "Texas", metroplex: "Dallas–Fort Worth Metroplex", subCity: "Frisco" });
    assert.throws(() => resolveArea("Atlantis"));
    assert.throws(() => resolveCuisine("Klingon"));
    assert.throws(() => buildShortlist([], "Klingon"));
    assert.equal(buildShortlist([mk("Pie", {})], "Pizza").rejected.length, 1);
  });

  it("[#23 RD-08] S-08 hand-launched and read-only: no schedule, no network, no secrets in the slice", () => {
    for (const f of ["lib/scout/shortlist.ts", "scripts/scout-shortlist.ts"]) {
      const src = readFileSync(resolve(ROOT, f), "utf8");
      assert.doesNotMatch(src, /fetch\(|https?\.request|process\.env|node:http|node:net|child_process|stripe|twilio/i);
    }
    const pkg = readFileSync(resolve(ROOT, "package.json"), "utf8");
    assert.match(pkg, /"scout:shortlist"/);
    assert.doesNotMatch(readFileSync(resolve(ROOT, ".github/workflows/ci.yml"), "utf8"), /scout/i);
  });

  it("[#23 RD-09] S-09 ranking, tie-break, demotion, evidence and closed rules are covered by this suite", () => {
    assert.match(renderMarkdown("Frisco", "Indian", buildShortlist([mk("A")], "Indian")), /Shortlist \(1\)/);
  });
});
