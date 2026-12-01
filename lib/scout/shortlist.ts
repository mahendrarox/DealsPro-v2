/**
 * Scout shortlist — ranking and evidence rules (Issue #23, S-01..S-08).
 *
 * Pure functions only: no network, no writes, no credentials. The command in
 * scripts/scout-shortlist.ts feeds hand-gathered, cited candidates through
 * these rules. Nothing here invents data.
 */

/** UC-466: the controlled cuisine list. */
export const CUISINES = ["Indian", "Pizza", "Thai", "Mexican", "Chinese", "Other"] as const;
export type Cuisine = (typeof CUISINES)[number];

/** UC-195–UC-196: State → Metroplex → Sub-city. No free-text city. */
export const CITY_HIERARCHY: Record<string, Record<string, string[]>> = {
  Texas: { "Dallas–Fort Worth Metroplex": ["Frisco"] },
};

export const SHORTLIST_SIZE = 10;

export interface Cited<T> { value: T; sourceUrl: string }
export interface RedFlag { kind: "no-takeout" | "food-safety"; evidence: string; sourceUrl: string }
export interface Candidate {
  name: string;
  cuisine: string;
  rating: Cited<number>;
  reviewVolume: Cited<number>;
  takeout: { fit: boolean; evidence: string; sourceUrl: string };
  redFlags: RedFlag[];
  pitch: string;
  permanentlyClosed?: { verified: boolean; sourceUrl: string };
}
export interface Entry extends Candidate { flagged: boolean; allFlags: RedFlag[] }
export interface Rejection { name: string; reason: string }
export interface Result { shortlist: Entry[]; belowCut: Entry[]; excluded: Rejection[]; rejected: Rejection[] }

export function resolveArea(area: string): { state: string; metroplex: string; subCity: string } {
  for (const [state, metros] of Object.entries(CITY_HIERARCHY))
    for (const [metroplex, subs] of Object.entries(metros)) {
      const subCity = subs.find((s) => s.toLowerCase() === area.toLowerCase());
      if (subCity) return { state, metroplex, subCity };
    }
  throw new Error(`Unknown area "${area}": must be a sub-city in the State → Metroplex → Sub-city hierarchy (UC-195–196)`);
}

export function resolveCuisine(cuisine: string): Cuisine {
  const c = CUISINES.find((x) => x.toLowerCase() === cuisine.toLowerCase());
  if (!c) throw new Error(`Unknown cuisine "${cuisine}": must be one of ${CUISINES.join(", ")} (UC-466)`);
  return c;
}

const isUrl = (u: unknown) => typeof u === "string" && /^https?:\/\/\S+$/.test(u);
const nonEmpty = (s: unknown) => typeof s === "string" && s.trim().length > 0;

/** S-05: returns the reason an entry is not listed, or null if fully evidenced. */
export function evidenceProblem(c: Partial<Candidate>): string | null {
  if (!nonEmpty(c.name)) return "missing name";
  if (!nonEmpty(c.cuisine)) return "missing cuisine";
  if (typeof c.rating?.value !== "number" || !isUrl(c.rating?.sourceUrl)) return "rating missing or uncited";
  if (typeof c.reviewVolume?.value !== "number" || !isUrl(c.reviewVolume?.sourceUrl)) return "review volume missing or uncited";
  if (c.rating.sourceUrl !== c.reviewVolume.sourceUrl) return "rating and review volume are not from the same listing";
  if (typeof c.takeout?.fit !== "boolean" || !nonEmpty(c.takeout?.evidence) || !isUrl(c.takeout?.sourceUrl)) return "takeout fit missing or uncited";
  if (!Array.isArray(c.redFlags)) return "red flags not stated";
  for (const f of c.redFlags)
    if (!nonEmpty(f?.evidence) || !isUrl(f?.sourceUrl)) return "red flag without evidence";
  if (!nonEmpty(c.pitch)) return "missing reason-to-talk line";
  return null;
}

/** S-03: lexicographic, deterministic comparator. */
export function compareEntries(a: Entry, b: Entry): number {
  if (a.flagged !== b.flagged) return a.flagged ? 1 : -1;                       // (1) no red flags first
  if (a.takeout.fit !== b.takeout.fit) return a.takeout.fit ? -1 : 1;           // (2) takeout yes before no
  if (a.rating.value !== b.rating.value) return b.rating.value - a.rating.value; // (3) higher rating
  if (a.reviewVolume.value !== b.reviewVolume.value) return b.reviewVolume.value - a.reviewVolume.value; // (4) more reviews
  return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;                         // (5) alphabetical
}

export function buildShortlist(candidates: Candidate[], cuisine: string, size = SHORTLIST_SIZE): Result {
  const want = resolveCuisine(cuisine);
  const excluded: Rejection[] = [];
  const rejected: Rejection[] = [];
  const entries: Entry[] = [];
  for (const c of candidates) {
    // S-04: verified permanently closed → excluded entirely.
    if (c.permanentlyClosed?.verified === true && isUrl(c.permanentlyClosed.sourceUrl)) {
      excluded.push({ name: c.name, reason: `permanently closed (${c.permanentlyClosed.sourceUrl})` });
      continue;
    }
    if (c.cuisine !== want) { rejected.push({ name: c.name, reason: `cuisine ${c.cuisine} is not ${want}` }); continue; }
    const problem = evidenceProblem(c);
    if (problem) { rejected.push({ name: c.name ?? "(unnamed)", reason: problem }); continue; }
    // S-04(a): no takeout service is itself a red flag, evidenced by the takeout citation.
    const allFlags = c.takeout.fit
      ? c.redFlags
      : [...c.redFlags, { kind: "no-takeout" as const, evidence: c.takeout.evidence, sourceUrl: c.takeout.sourceUrl }];
    entries.push({ ...c, allFlags, flagged: allFlags.length > 0 });
  }
  const ranked = entries.sort(compareEntries);
  return { shortlist: ranked.slice(0, size), belowCut: ranked.slice(size), excluded, rejected };
}

const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");

export function renderMarkdown(area: string, cuisine: string, r: Result): string {
  const h = resolveArea(area);
  const row = (e: Entry, i?: number) =>
    `| ${i ?? "–"} | ${cell(e.name)} | ${e.cuisine} | [${e.rating.value}](${e.rating.sourceUrl}) | [${e.reviewVolume.value}](${e.reviewVolume.sourceUrl}) | ` +
    `${e.takeout.fit ? "Yes" : "No"} — ${cell(e.takeout.evidence)} ([source](${e.takeout.sourceUrl})) | ` +
    `${e.allFlags.length ? e.allFlags.map((f) => `${f.kind}: ${cell(f.evidence)} ([source](${f.sourceUrl}))`).join("<br>") : "None"} | ${cell(e.pitch)} |`;
  const head =
    "| # | Name | Cuisine | Rating | Review volume | Takeout fit | Red flags | Reason to talk to them |\n|---|---|---|---|---|---|---|---|";
  const out = [
    `# Scout shortlist — ${h.subCity} ${cuisine}`,
    "",
    `Area: ${h.state} › ${h.metroplex} › ${h.subCity}. Cuisine: ${cuisine}. Generated by \`npm run scout:shortlist\`; every fact links to its public source.`,
    "",
    "Ranking (S-03, lexicographic): no red flags first; takeout fit yes before no; higher rating; higher review volume; ties alphabetical by name.",
    "",
    `## Shortlist (${r.shortlist.length})`,
    "",
    head,
    ...r.shortlist.map((e, i) => row(e, i + 1)),
  ];
  if (r.belowCut.length)
    out.push("", `## Screened but below the top ${r.shortlist.length}`, "",
      "Eligible and evidenced, but ranked beneath the cut. Flagged entries are still listed, with their evidence.", "", head,
      ...r.belowCut.map((e, i) => row(e, r.shortlist.length + i + 1)));
  if (r.excluded.length)
    out.push("", "## Excluded", "", ...r.excluded.map((x) => `- ${x.name}: ${x.reason}`));
  if (r.rejected.length)
    out.push("", "## Rejected", "", ...r.rejected.map((x) => `- ${x.name}: ${x.reason}`));
  return out.join("\n") + "\n";
}
