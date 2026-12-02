/**
 * Reads Scout's shortlist Markdown (the single source of truth) and turns it
 * into plain data. Nothing here produces HTML: the page renders these strings
 * through React, which escapes them.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const SHORTLIST_PATH = "data/scout/frisco-indian-shortlist.md";

export interface Fact { text: string; url: string | null }
export interface DiscoverEntry {
  rank: number;
  name: string;
  cuisine: string;
  rating: Fact;
  reviews: Fact;
  takeoutFit: string; // "Yes" | "No" | raw text
  takeoutEvidence: Fact[];
  redFlags: Fact[]; // empty means "No red flags"
  reasons: Fact[];
}
export interface DiscoverData { rankingRule: string; area: string; entries: DiscoverEntry[] }

/** Only http(s) URLs become links; anything else is treated as missing. */
export function safeUrl(raw: string | undefined | null): string | null {
  const u = (raw ?? "").trim();
  if (!u) return null;
  try {
    const p = new URL(u);
    return p.protocol === "http:" || p.protocol === "https:" ? p.href : null;
  } catch {
    return null;
  }
}

/** Splits `text ([source](url)); more text ([source](url))` into facts.
 *  The URL may contain balanced parentheses at any depth. */
export function parseFacts(cell: string): Fact[] {
  const facts: Fact[] = [];
  const marker = "([source](";
  let last = 0;
  let from = 0;
  for (;;) {
    const at = cell.indexOf(marker, from);
    if (at < 0) break;
    const start = at + marker.length;
    let depth = 0;
    let end = -1;
    for (let i = start; i < cell.length; i++) {
      const ch = cell[i];
      if (ch === "(") depth++;
      else if (ch === ")") {
        if (depth === 0) { end = i; break; }
        depth--;
      }
    }
    if (end < 0 || cell[end + 1] !== ")") { from = start; continue; } // unbalanced: not a citation
    const text = cell.slice(last, at).trim();
    if (text) facts.push({ text, url: safeUrl(cell.slice(start, end)) });
    last = end + 2;
    const tail = /^\s*;?\s*/.exec(cell.slice(last));
    last += tail ? tail[0].length : 0;
    from = last;
  }
  const rest = cell.slice(last).trim();
  if (rest) facts.push({ text: rest, url: null });
  return facts;
}

const NO_FLAGS = /^(none found|none|no red flags|-|—)?$/i;

/** Splits a table row on unescaped `|` only, then turns `\\|` back into `|`. */
export function splitRow(line: string): string[] {
  const cells: string[] = [];
  let cur = "";
  for (let i = 1; i < line.length; i++) { // index 0 is the leading pipe
    const ch = line[i];
    if (ch === "\\" && line[i + 1] === "|") { cur += "|"; i++; }
    else if (ch === "|") { cells.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  if (cur.trim()) cells.push(cur.trim()); // text after the last pipe (no closing pipe)
  return cells;
}

export function parseShortlist(md: string): DiscoverData {
  const lines = md.split(/\r?\n/);
  const rule = lines.find((l) => /^Ranking\b/i.test(l)) ?? "";
  const area = lines.find((l) => /^Area:/i.test(l)) ?? "";
  const entries: DiscoverEntry[] = [];
  for (const line of lines) {
    if (!line.startsWith("|")) continue;
    const cells = splitRow(line);
    if (cells.length < 8 || !/^\d+$/.test(cells[0])) continue;
    const [num, name, cuisine, rating, reviews, takeout, flags, reason] = cells;
    const takeoutFacts = parseFacts(takeout);
    const first = takeoutFacts[0]?.text ?? "";
    const fit = /^(yes|no)\b/i.exec(first)?.[1] ?? "";
    const evidence = takeoutFacts.map((f, i) =>
      i === 0 ? { ...f, text: f.text.replace(/^(yes|no)\s*:?\s*/i, "") } : f,
    );
    entries.push({
      rank: Number(num),
      name,
      cuisine,
      rating: parseFacts(rating)[0] ?? { text: rating, url: null },
      reviews: parseFacts(reviews)[0] ?? { text: reviews, url: null },
      takeoutFit: fit ? fit[0].toUpperCase() + fit.slice(1).toLowerCase() : first,
      takeoutEvidence: evidence,
      redFlags: NO_FLAGS.test(flags) ? [] : parseFacts(flags),
      reasons: parseFacts(reason),
    });
  }
  return { rankingRule: rule, area, entries };
}

export function loadShortlist(root: string = process.cwd()): DiscoverData {
  return parseShortlist(readFileSync(join(root, SHORTLIST_PATH), "utf8"));
}
