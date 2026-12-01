/**
 * Scout shortlist — ranking, evidence validation, rendering. Pure functions.
 * Issue #23. Read-only: no network, no external writes (S-08).
 */

/** UC-466 controlled cuisine list. */
export const CUISINES = ["Indian", "Pizza", "Thai", "Mexican", "Chinese", "Other"] as const;
export type Cuisine = (typeof CUISINES)[number];

/** UC-195/UC-196 hierarchy: State → Metroplex → Sub-city. */
export const AREAS: Record<string, { state: string; metroplex: string; subCity: string }> = {
  frisco: { state: "Texas", metroplex: "Dallas–Fort Worth Metroplex", subCity: "Frisco" },
};

export type Fact<T> = { value: T; sourceUrl: string };
export type RedFlag = {
  kind: "no-takeout" | "food-safety";
  evidence: string;
  sourceUrl: string;
};
export type Candidate = {
  name: string;
  cuisine: string;
  /** Rating and review volume must come from the same public listing (S-05). */
  rating: Fact<number>;
  reviewVolume: Fact<number>;
  takeout: { fit: boolean; evidence: string; sourceUrl: string };
  redFlags: RedFlag[];
  permanentlyClosed?: { verified: boolean; sourceUrl: string };
  pitch: string;
};
export type Rejection = { name: string; reason: string };

export function resolveArea(area: string) {
  const a = AREAS[area.trim().toLowerCase()];
  if (!a) throw new Error(`Unknown area "${area}". Known: ${Object.keys(AREAS).join(", ")}`);
  return a;
}

export function resolveCuisine(cuisine: string): Cuisine {
  const c = CUISINES.find((x) => x.toLowerCase() === cuisine.trim().toLowerCase());
  if (!c) throw new Error(`Unknown cuisine "${cuisine}". UC-466 list: ${CUISINES.join(", ")}`);
  return c;
}

const isUrl = (s: unknown): s is string => typeof s === "string" && /^https?:\/\/\S+$/.test(s);
const hasText = (s: unknown): s is string => typeof s === "string" && s.trim().length > 0;

/** S-05: returns the reason an entry cannot be listed, or null if fully evidenced. */
export function evidenceProblem(c: Candidate): string | null {
  if (!hasText(c.name)) return "missing name";
  if (!hasText(c.pitch)) return "missing reason-to-talk line";
  if (typeof c.rating?.value !== "number" || !isUrl(c.rating?.sourceUrl)) return "rating without source URL";
  if (typeof c.reviewVolume?.value !== "number" || !isUrl(c.reviewVolume?.sourceUrl))
    return "review volume without source URL";
  if (c.rating.sourceUrl !== c.reviewVolume.sourceUrl)
    return "rating and review volume are not from the same listing";
  if (typeof c.takeout?.fit !== "boolean" || !hasText(c.takeout.evidence) || !isUrl(c.takeout.sourceUrl))
    return "takeout fit without evidence or source URL";
  for (const f of c.redFlags ?? []) {
    if (!hasText(f.evidence) || !isUrl(f.sourceUrl)) return "red flag without evidence or source URL";
  }
  return null;
}

/** S-04: red flag is (a) no takeout, or (b) food-safety reports — each with evidence. */
export function allRedFlags(c: Candidate): RedFlag[] {
  const flags = [...(c.redFlags ?? [])];
  if (!c.takeout.fit && !flags.some((f) => f.kind === "no-takeout")) {
    flags.push({ kind: "no-takeout", evidence: c.takeout.evidence, sourceUrl: c.takeout.sourceUrl });
  }
  return flags;
}

/**
 * S-03 ranking, lexicographic:
 *  1. no red flags first  2. takeout fit yes before no  3. higher rating
 *  4. higher review volume  5. alphabetical by name.
 */
export function compareCandidates(a: Candidate, b: Candidate): number {
  const fa = allRedFlags(a).length > 0 ? 1 : 0;
  const fb = allRedFlags(b).length > 0 ? 1 : 0;
  if (fa !== fb) return fa - fb;
  if (a.takeout.fit !== b.takeout.fit) return a.takeout.fit ? -1 : 1;
  if (a.rating.value !== b.rating.value) return b.rating.value - a.rating.value;
  if (a.reviewVolume.value !== b.reviewVolume.value) return b.reviewVolume.value - a.reviewVolume.value;
  return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
}

export function buildShortlist(candidates: Candidate[], cuisine: Cuisine, size = 10) {
  const rejected: Rejection[] = [];
  const kept: Candidate[] = [];
  for (const c of candidates) {
    if (c.permanentlyClosed?.verified === true) {
      rejected.push({ name: c.name, reason: "permanently closed (verified)" });
      continue;
    }
    if (c.cuisine !== cuisine) {
      rejected.push({ name: c.name, reason: `cuisine ${c.cuisine} is not ${cuisine}` });
      continue;
    }
    const problem = evidenceProblem(c);
    if (problem) {
      rejected.push({ name: c.name || "(unnamed)", reason: `uncited fact: ${problem}` });
      continue;
    }
    kept.push(c);
  }
  const ranked = [...kept].sort(compareCandidates).slice(0, size);
  return { ranked, rejected };
}

const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\n/g, " ");

export function renderMarkdown(
  area: ReturnType<typeof resolveArea>,
  cuisine: Cuisine,
  ranked: Candidate[],
  rejected: Rejection[],
): string {
  const lines = [
    `# Scout shortlist — ${area.subCity} ${cuisine}`,
    "",
    `Area: ${area.state} › ${area.metroplex} › ${area.subCity}. Ranking (deterministic): no red flags first; takeout fit yes before no; higher rating; higher review volume; alphabetical by name.`,
    "",
    "| # | Name | Cuisine | Rating | Reviews | Takeout fit | Red flags | Why talk to them |",
    "|---|------|---------|--------|---------|-------------|-----------|------------------|",
  ];
  ranked.forEach((c, i) => {
    const flags = allRedFlags(c);
    const flagText = flags.length
      ? flags.map((f) => `${f.kind}: ${f.evidence} ([source](${f.sourceUrl}))`).join("; ")
      : "none";
    lines.push(
      `| ${i + 1} | ${cell(c.name)} | ${c.cuisine} | ${c.rating.value} ([source](${c.rating.sourceUrl})) | ${c.reviewVolume.value} ([source](${c.reviewVolume.sourceUrl})) | ${c.takeout.fit ? "yes" : "no"} — ${cell(c.takeout.evidence)} ([source](${c.takeout.sourceUrl})) | ${cell(flagText)} | ${cell(c.pitch)} |`,
    );
  });
  if (rejected.length) {
    lines.push("", "## Not listed", "", ...rejected.map((r) => `- ${r.name}: ${r.reason}`));
  }
  return lines.join("\n") + "\n";
}
