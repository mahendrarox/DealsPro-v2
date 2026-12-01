/**
 * Scout shortlist command (Issue #23). Hand-launched, read-only: reads a local
 * candidates file and writes one local markdown file. No network, no secrets.
 *
 *   npm run scout:shortlist -- --area Frisco --cuisine Indian
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { AREAS, CUISINES, buildShortlist, renderMarkdown, type Candidate } from "../lib/scout/shortlist.ts";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const area = arg("area");
const cuisine = arg("cuisine");
if (!area || !cuisine || !(area in AREAS) || !(CUISINES as readonly string[]).includes(cuisine)) {
  console.error(
    `Usage: scout:shortlist --area <${Object.keys(AREAS).join("|")}> --cuisine <${CUISINES.join("|")}>`,
  );
  process.exit(2);
}
const slug = `${area}-${cuisine}`.toLowerCase();
const dir = resolve(import.meta.dirname, "../data/scout");
const candidates = JSON.parse(readFileSync(`${dir}/${slug}-candidates.json`, "utf8")) as Candidate[];
const result = buildShortlist(candidates, cuisine);
writeFileSync(`${dir}/${slug}-shortlist.md`, renderMarkdown(area, cuisine, result));
console.log(`Wrote data/scout/${slug}-shortlist.md (${result.shortlist.length} entries, ${result.rejected.length} rejected, ${result.excludedClosed.length} closed excluded)`);
