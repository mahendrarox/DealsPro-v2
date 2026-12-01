import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { buildShortlist, evidenceProblem, renderMarkdown, AREAS, CUISINES, type Candidate } from "../../lib/scout/shortlist.ts";

const ROOT = resolve(import.meta.dirname, "../..");
const U = (n: string) => `https://example.test/${n.replace(/\s+/g, "-")}`;
function mk(name: string, o: Partial<Candidate> & { r?: number; v?: number; take?: boolean } = {}): Candidate {
  const { r = 4, v = 10, take = true, ...rest } = o;
  return {
    name, cuisine: "Indian", pitch: `Talk to ${name}`,
    rating: { value: r, sourceUrl: U(name) }, reviewVolume: { value: v, sourceUrl: U(name) },
    takeout: { fit: take, evidence: take ? "Take-out: Yes" : "No takeout offered", sourceUrl: U(name + "-t") },
    redFlags: [], ...rest,
  };
}
const names = (c: Candidate[]) => buildShortlist(c, "Indian").shortlist.map((x) => x.name);

describe("scout shortlist", () => {
  it("[#23 RD-01] runs for Frisco + Indian and yields 10 entries, every fact cited", () => {
    const cands = JSON.parse(readFileSync(`${ROOT}/data/scout/frisco-indian-candidates.json`, "utf8")) as Candidate[];
    const r = buildShortlist(cands, "Indian");
    assert.equal(r.shortlist.length, 10);
    for (const c of r.shortlist) assert.equal(evidenceProblem(c), null);
    const md = readFileSync(`${ROOT}/data/scout/frisco-indian-shortlist.md`, "utf8");
    assert.equal(md, renderMarkdown("Frisco", "Indian", r), "committed shortlist is current");
  });

  it("[#23 RD-02] ranks lexicographically and deterministically", () => {
    const flagged = mk("Z Flagged", { r: 5, v: 999, redFlags: [{ kind: "food-safety", evidence: "e", sourceUrl: U("f") }] });
    const input = [
      flagged, mk("B Same", { r: 4, v: 10 }), mk("A Same", { r: 4, v: 10 }),
      mk("MoreReviews", { r: 4, v: 50 }), mk("TopRated", { r: 4.5, v: 1 }), mk("NoTake", { r: 5, v: 500, take: false }),
    ];
    const expected = ["TopRated", "MoreReviews", "A Same", "B Same", "Z Flagged", "NoTake"];
    assert.deepEqual(names(input), expected);
    assert.deepEqual(names([...input].reverse()), expected);
    assert.deepEqual(names(input), names(input));
  });

  it("[#23 RD-03] negative control: evidence-less entry rejected, closed restaurant excluded", () => {
    const noEvidence = { ...mk("NoEvidence"), rating: { value: 4, sourceUrl: "" } };
    const closed = mk("Closed", { permanentlyClosed: { verified: true, sourceUrl: U("c") } });
    const r = buildShortlist([mk("Ok"), noEvidence, closed], "Indian");
    assert.deepEqual(r.shortlist.map((x) => x.name), ["Ok"]);
    assert.equal(r.rejected[0].name, "NoEvidence");
    assert.deepEqual(r.excludedClosed, ["Closed"]);
  });

  it("[#23 RD-04] validate:prepr is wired and runs this suite", () => {
    const pkg = JSON.parse(readFileSync(`${ROOT}/package.json`, "utf8"));
    assert.match(pkg.scripts["validate:prepr"], /npm run test/);
    assert.ok(readdirSync(`${ROOT}/data/scout`).includes("frisco-indian-shortlist.md"));
  });

  it("[#23 RD-05] command takes --area and --cuisine and writes the shortlist file", () => {
    const out = execFileSync("npx", ["tsx", "scripts/scout-shortlist.ts", "--area", "Frisco", "--cuisine", "Indian"], { cwd: ROOT, encoding: "utf8" });
    assert.match(out, /frisco-indian-shortlist\.md/);
    assert.throws(() => execFileSync("npx", ["tsx", "scripts/scout-shortlist.ts", "--area", "Frisco", "--cuisine", "Sushi"], { cwd: ROOT, stdio: "pipe" }));
    assert.deepEqual([...CUISINES], ["Indian", "Pizza", "Thai", "Mexican", "Chinese", "Other"]);
    assert.deepEqual(AREAS.Frisco, { state: "Texas", metroplex: "Dallas–Fort Worth Metroplex" });
  });

  it("[#23 RD-06] every entry carries all required fields in the output table", () => {
    const md = renderMarkdown("Frisco", "Indian", buildShortlist([mk("Alpha")], "Indian"));
    for (const h of ["Name", "Cuisine", "Rating", "Reviews", "Takeout fit", "Red flags", "Reason to talk to them"]) assert.ok(md.includes(h));
    assert.ok(md.includes("Talk to Alpha") && md.includes("Take-out: Yes") && md.includes(U("Alpha")));
    assert.equal(evidenceProblem({ ...mk("X"), pitch: "" }), "missing reason-to-talk-to-them line");
  });

  it("[#23 RD-07] flagged entries rank last but stay listed with evidence; closed is excluded", () => {
    const f = mk("Flagged", { r: 5, v: 900, redFlags: [{ kind: "food-safety", evidence: "14 violations", sourceUrl: U("insp") }] });
    const closed = mk("Gone", { permanentlyClosed: { verified: true, sourceUrl: U("c") } });
    const r = buildShortlist([f, mk("Low", { r: 1 }), closed], "Indian");
    assert.deepEqual(r.shortlist.map((x) => x.name), ["Low", "Flagged"]);
    const md = renderMarkdown("Frisco", "Indian", r);
    assert.ok(md.includes("14 violations") && md.includes(U("insp")) && !md.includes("| Gone |"));
    const unverified = mk("Maybe", { permanentlyClosed: { verified: false, sourceUrl: U("c") } });
    assert.deepEqual(names([unverified]), ["Maybe"]);
  });

  it("[#23 RD-08] rating and volume must share one listing; every fact needs a source", () => {
    const split = { ...mk("Split"), reviewVolume: { value: 5, sourceUrl: U("other") } };
    assert.match(evidenceProblem(split)!, /same listing/);
    assert.match(evidenceProblem({ ...mk("T"), takeout: { fit: true, evidence: "", sourceUrl: U("t") } })!, /takeout/);
    assert.match(evidenceProblem(mk("F", { redFlags: [{ kind: "k", evidence: "e", sourceUrl: "" }] }))!, /red flag/);
    assert.deepEqual(names([split]), []);
  });

  it("[#23 RD-09] hand-launched and read-only: no schedule, no network, no external writes", () => {
    const code = readFileSync(`${ROOT}/lib/scout/shortlist.ts`, "utf8") + readFileSync(`${ROOT}/scripts/scout-shortlist.ts`, "utf8");
    assert.ok(!/fetch\(|https?\.request|process\.env|node:http|node:net|child_process/.test(code));
    const wf = readdirSync(`${ROOT}/.github/workflows`).map((f) => readFileSync(`${ROOT}/.github/workflows/${f}`, "utf8")).join("\n");
    assert.ok(!/scout[:-]shortlist/.test(wf), "no workflow runs Scout");
    const pkg = JSON.parse(readFileSync(`${ROOT}/package.json`, "utf8"));
    assert.ok(!Object.entries(pkg.scripts).some(([k, v]) => k !== "scout:shortlist" && /scout/.test(String(v))), "not chained into other scripts");
  });
});
