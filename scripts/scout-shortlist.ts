/**
 * Usage: npm run scout:shortlist -- --area Frisco --cuisine Indian
 * Reads  data/scout/<area>-<cuisine>-candidates.json (hand-gathered, every fact cited)
 * Writes data/scout/<area>-<cuisine>-shortlist.md
 * Hand-launched, read-only: no network, no external writes (S-08).
 */
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { buildShortlist, renderMarkdown, resolveArea, resolveCuisine, type Candidate } from "../lib/scout/shortlist.ts";

function arg(name: string): string {
  const i = process.argv.indexOf(`--${name}`);
  const v = i >= 0 ? process.argv[i + 1] : undefined;
  if (!v || v.startsWith("--")) throw new Error(`Missing --${name}`);
  return v;
}

const area = resolveArea(arg("area"));
const cuisine = resolveCuisine(arg("cuisine"));
const slug = `${area.subCity}-${cuisine}`.toLowerCase();
const input = `data/scout/${slug}-candidates.json`;
if (!existsSync(input)) throw new Error(`No candidate evidence file at ${input}`);
const { ranked, rejected } = buildShortlist(JSON.parse(readFileSync(input, "utf8")) as Candidate[], cuisine);
const out = `data/scout/${slug}-shortlist.md`;
writeFileSync(out, renderMarkdown(area, cuisine, ranked, rejected));
console.log(`Wrote ${out}: ${ranked.length} entries, ${rejected.length} not listed.`);
if (ranked.length < 10) {
  console.error(`Only ${ranked.length} fully evidenced entries; 10 required.`);
  process.exitCode = 2;
}
