/**
 * Scout shortlist command (Issue #23, S-01). Hand-launched, read-only:
 * reads a local candidates file, writes one local markdown file.
 *
 *   npm run scout:shortlist -- --area Frisco --cuisine Indian
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { buildShortlist, renderMarkdown, resolveArea, resolveCuisine, type Candidate } from "../lib/scout/shortlist.ts";

const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const area = arg("area");
const cuisine = arg("cuisine");
if (!area || !cuisine) {
  console.error("usage: npm run scout:shortlist -- --area <sub-city> --cuisine <cuisine>");
  process.exit(2);
}
try {
  const sub = resolveArea(area).subCity;
  const cui = resolveCuisine(cuisine);
  const slug = `${sub}-${cui}`.toLowerCase();
  const root = join(import.meta.dirname, "..", "data", "scout");
  const candidates: Candidate[] = JSON.parse(readFileSync(join(root, `${slug}-candidates.json`), "utf8"));
  const result = buildShortlist(candidates, cui);
  const out = join(root, `${slug}-shortlist.md`);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, renderMarkdown(sub, cui, result));
  console.log(`Wrote ${out}: ${result.shortlist.length} listed, ${result.belowCut.length} below cut, ${result.excluded.length} excluded, ${result.rejected.length} rejected`);
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
