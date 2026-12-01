/**
 * Scout shortlist — ranking and evidence rules (Issue #23, S-01..S-09).
 * Pure functions: no network, no clock, no writes. Same input -> same order.
 */

/** UC-466 controlled cuisine list. */
export const CUISINES = ["Indian", "Pizza", "Thai", "Mexican", "Chinese", "Other"] as const;

/** UC-195/UC-196: State -> Metroplex -> Sub-city. Only the first-run branch is built. */
export const AREAS: Record<string, { state: string; metroplex: string }> = {
  Frisco: { state: "Texas", metroplex: "Dallas–Fort Worth Metroplex" },
};

export const SHORTLIST_SIZE = 10;

export type Cited<T> = { value: T; sourceUrl: string };
export type RedFlag = { kind: string; evidence: string; sourceUrl: string };
export type Candidate = {
  name: string;
  cuisine: string;
  rating: Cited<number>;
  reviewVolume: Cited<number>;
  takeout: { fit: boolean; evidence: string; sourceUrl: string };
  redFlags: RedFlag[];
  pitch: string;
  permanentlyClosed?: { verified: boolean; sourceUrl: string };
};

export type Rejection = { name: string; reason: string };
export type Result = { shortlist: Candidate[]; rejected: Rejection[]; excludedClosed: string[] };

const isUrl = (s: unknown): boolean => typeof s === "string" && /^https?:\/\/\S+$/.test(s);
const isText = (s: unknown): boolean => typeof s === "string" && s.trim().length > 0;
const isNum = (n: unknown): boolean => typeof n === "number" && Number.isFinite(n);

/** S-05: returns the reason an entry cannot be listed, or null if its evidence is complete. */
export function evidenceProblem(c: Partial<Candidate> | null | undefined): string | null {
  if (!c || !isText(c.name)) return "missing name";
  if (!isText(c.cuisine)) return "missing cuisine";
  if (!c.rating || !isNum(c.rating.value) || !isUrl(c.rating.sourceUrl)) return "rating without a cited source";
  if (!c.reviewVolume || !isNum(c.reviewVolume.value) || !isUrl(c.reviewVolume.sourceUrl))
    return "review volume without a cited source";
  if (c.rating.sourceUrl !== c.reviewVolume.sourceUrl)
    return "rating and review volume are not from the same listing";
  const t = c.takeout;
  if (!t || typeof t.fit !== "boolean" || !isText(t.evidence) || !isUrl(t.sourceUrl))
    return "takeout fit without evidence and source";
  if (!Array.isArray(c.redFlags)) return "red flags missing (use [] for none)";
  for (const f of c.redFlags)
    if (!f || !isText(f.kind) || !isText(f.evidence) || !isUrl(f.sourceUrl)) return "red flag without evidence and source";
  if (!isText(c.pitch)) return "missing reason-to-talk-to-them line";
  return null;
}

/** S-04: a red flag is a listed flag, or no takeout service. */
export function allFlags(c: Candidate): RedFlag[] {
  const flags = [...c.redFlags];
  if (!c.takeout.fit)
    flags.push({ kind: "no-takeout", evidence: c.takeout.evidence, sourceUrl: c.takeout.sourceUrl });
  return flags;
}

/**
 * S-03 ranking, lexicographic:
 * (1) no red flags first; (2) takeout fit yes before no; (3) higher rating;
 * (4) higher review volume; (5) alphabetical by name.
 */
export function compareCandidates(a: Candidate, b: Candidate): number {
  const flagA = allFlags(a).length > 0 ? 1 : 0;
  const flagB = allFlags(b).length > 0 ? 1 : 0;
  if (flagA !== flagB) return flagA - flagB;
  if (a.takeout.fit !== b.takeout.fit) return a.takeout.fit ? -1 : 1;
  if (a.rating.value !== b.rating.value) return b.rating.value - a.rating.value;
  if (a.reviewVolume.value !== b.reviewVolume.value) return b.reviewVolume.value - a.reviewVolume.value;
  return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
}

export function buildShortlist(candidates: Candidate[], cuisine: string, size = SHORTLIST_SIZE): Result {
  const rejected: Rejection[] = [];
  const excludedClosed: string[] = [];
  const kept: Candidate[] = [];
  for (const c of candidates) {
    if (c?.permanentlyClosed?.verified === true && isUrl(c.permanentlyClosed.sourceUrl)) {
      excludedClosed.push(c.name);
      continue;
    }
    const problem = evidenceProblem(c);
    if (problem) {
      rejected.push({ name: String(c?.name ?? "(unnamed)"), reason: problem });
      continue;
    }
    if (c.cuisine !== cuisine) {
      rejected.push({ name: c.name, reason: `cuisine ${c.cuisine} is not ${cuisine}` });
      continue;
    }
    kept.push(c);
  }
  kept.sort(compareCandidates);
  return { shortlist: kept.slice(0, size), rejected, excludedClosed };
}

const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();

export function renderMarkdown(area: string, cuisine: string, r: Result): string {
  const h = AREAS[area];
  const lines = [
    `# Scout shortlist — ${area}, ${cuisine}`,
    "",
    `Area: ${h.state} › ${h.metroplex} › ${area}. Ranked by: no red flags, takeout fit, rating, review volume, name (A–Z). Every fact cites its source.`,
    "",
    "| # | Name | Cuisine | Rating | Reviews | Takeout fit (evidence) | Red flags (evidence) | Reason to talk to them |",
    "|---|------|---------|--------|---------|------------------------|----------------------|------------------------|",
  ];
  r.shortlist.forEach((c, i) => {
    const flags = allFlags(c);
    const flagText = flags.length
      ? flags.map((f) => `${f.kind}: ${f.evidence} ([source](${f.sourceUrl}))`).join("; ")
      : "None";
    lines.push(
      `| ${i + 1} | ${cell(c.name)} | ${cell(c.cuisine)} | ${c.rating.value} ([source](${c.rating.sourceUrl})) | ${c.reviewVolume.value} ([source](${c.reviewVolume.sourceUrl})) | ${c.takeout.fit ? "Yes" : "No"} — ${cell(c.takeout.evidence)} ([source](${c.takeout.sourceUrl})) | ${cell(flagText)} | ${cell(c.pitch)} |`,
    );
  });
  lines.push("");
  if (r.excludedClosed.length) lines.push(`Excluded (verified permanently closed): ${r.excludedClosed.join(", ")}.`, "");
  if (r.rejected.length) lines.push("Rejected (evidence rule): " + r.rejected.map((x) => `${x.name} (${x.reason})`).join("; ") + ".", "");
  return lines.join("\n");
}
