/**
 * Scout shortlist command. Hand-launched only; reads a local candidates file
 * and writes a local shortlist file. No network, no credentials, no external writes.
 *
 *   npm run scout:shortlist -- --area Frisco --cuisine Indian
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import {
  buildShortlist, renderMarkdown, resolveArea, resolveCuisine, type Candidate,
} from "../lib/scout/shortlist.ts";

const arg = (n: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};

try {
  const areaArg = arg("area");
  const cuisineArg = arg("cuisine");
  if (!areaArg || !cuisineArg) throw new Error("usage: scout:shortlist -- --area <sub-city> --cuisine <cuisine>");
  const area = resolveArea(areaArg);
  const cuisine = resolveCuisine(cuisineArg);
  const slug = `${area.subCity}-${cuisine}`.toLowerCase();
  const root = resolve(import.meta.dirname, "..");
  const inFile = resolve(root, `data/scout/${slug}-candidates.json`);
  const outFile = resolve(root, `data/scout/${slug}-shortlist.md`);
  const candidates = JSON.parse(readFileSync(inFile, "utf8")) as Candidate[];
  const result = buildShortlist(candidates, cuisine);
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, renderMarkdown(area, cuisine, result));
  console.log(`Wrote ${outFile}: ${result.entries.length} entries, ${result.excluded.length} excluded, ${result.rejected.length} rejected.`);
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
