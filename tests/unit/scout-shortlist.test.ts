import { test } from "node:test";
import assert from "node:assert/strict";
import { buildShortlist, resolveArea, resolveCuisine, renderMarkdown, type Candidate } from "../../lib/scout/shortlist.ts";

const u = (n: string) => `https://example.test/${n}`;
const mk = (name: string, o: Partial<Candidate> = {}): Candidate => ({
  name,
  cuisine: "Indian",
  rating: { value: 4.5, sourceUrl: u(name) },
  reviewVolume: { value: 100, sourceUrl: u(name) },
  takeout: { fit: true, evidence: "offers takeout", sourceUrl: u(name) },
  redFlags: [],
  pitch: "pitch",
  ...o,
});
const names = (c: Candidate[]) => buildShortlist(c, "Indian").ranked.map((x) => x.name);

test("[#23 S-03] rating, then volume, then name break ties in order", () => {
  assert.deepEqual(
    names([
      mk("C", { rating: { value: 4.0, sourceUrl: u("C") } }),
      mk("B", { reviewVolume: { value: 50, sourceUrl: u("B") } }),
      mk("A"),
      mk("A2"),
    ]),
    ["A", "A2", "B", "C"],
  );
});

test("[#23 S-03] ranking is deterministic regardless of input order", () => {
  const set = [mk("X"), mk("Y", { rating: { value: 4.9, sourceUrl: u("Y") } }), mk("Z")];
  assert.deepEqual(names(set), names([...set].reverse()));
});

test("[#23 S-03] takeout yes outranks no even with a higher rating; flagged ranks last", () => {
  const noTake = mk("N", {
    rating: { value: 5, sourceUrl: u("N") },
    takeout: { fit: false, evidence: "dine-in only", sourceUrl: u("N") },
  });
  const flagged = mk("F", {
    rating: { value: 5, sourceUrl: u("F") },
    redFlags: [{ kind: "food-safety", evidence: "recent reviews cite hygiene", sourceUrl: u("F") }],
  });
  assert.deepEqual(names([flagged, noTake, mk("OK", { rating: { value: 3, sourceUrl: u("OK") } })]), ["OK", "F", "N"]);
});

test("[#23 S-04] no-takeout is a red flag shown with evidence; flagged entries stay listed", () => {
  const noTake = mk("N", { takeout: { fit: false, evidence: "dine-in only", sourceUrl: u("N") } });
  const md = renderMarkdown(resolveArea("Frisco"), "Indian", buildShortlist([noTake], "Indian").ranked, []);
  assert.match(md, /no-takeout: dine-in only/);
});

test("[#23 S-04] permanently closed (verified) is excluded", () => {
  const r = buildShortlist([mk("Gone", { permanentlyClosed: { verified: true, sourceUrl: u("g") } }), mk("Open")], "Indian");
  assert.deepEqual(r.ranked.map((x) => x.name), ["Open"]);
});

test("[#23 S-05] negative control: entry without evidence is rejected", () => {
  const bad = mk("Bad", { rating: { value: 4.9, sourceUrl: "" } });
  const r = buildShortlist([bad, mk("Good")], "Indian");
  assert.deepEqual(r.ranked.map((x) => x.name), ["Good"]);
  assert.match(r.rejected[0].reason, /uncited/);
});

test("[#23 S-05] rating and volume from different listings are rejected", () => {
  const bad = mk("Split", { reviewVolume: { value: 9, sourceUrl: u("other") } });
  assert.equal(buildShortlist([bad], "Indian").ranked.length, 0);
});

test("[#23 S-02] entry without a pitch line is not listed", () => {
  assert.equal(buildShortlist([mk("P", { pitch: " " })], "Indian").ranked.length, 0);
});

test("[#23 S-01] list is capped at 10", () => {
  assert.equal(names(Array.from({ length: 15 }, (_, i) => mk(`R${String(i).padStart(2, "0")}`))).length, 10);
});

test("[#23 S-07] area follows the State → Metroplex → Sub-city hierarchy; cuisine from UC-466 list", () => {
  assert.deepEqual(resolveArea("frisco"), { state: "Texas", metroplex: "Dallas–Fort Worth Metroplex", subCity: "Frisco" });
  assert.equal(resolveCuisine("indian"), "Indian");
  assert.throws(() => resolveCuisine("Klingon"));
  assert.throws(() => resolveArea("Atlantis"));
});
