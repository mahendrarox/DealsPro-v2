#!/usr/bin/env node
/**
 * Issue-level traceability: acceptance criterion (RD-NN) -> test -> result.
 *
 *   node scripts/rd-evidence.mjs --issue 20 --body issue-body.md --log validation.log
 *
 * Reads the Issue's acceptance criteria (lines like `- RD-01: ...`) and the
 * output of `npm run validate:prepr`. A test belongs to a criterion when its
 * title carries the tag `[#<issue> RD-NN]`. Prints a Markdown table, and
 * exits 1 if any criterion has no passing test or has a failing one.
 * Extends the spec-level UC traceability (`rtm.mjs`); does not replace it.
 */
import { readFileSync } from "node:fs";

const arg = (n) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const issue = arg("issue");
const bodyFile = arg("body");
const logFile = arg("log");
if (!issue || !bodyFile || !logFile) {
  console.error("usage: rd-evidence.mjs --issue N --body FILE --log FILE");
  process.exit(2);
}

const body = readFileSync(bodyFile, "utf8");
const log = readFileSync(logFile, "utf8");

const criteria = [...body.matchAll(/^\s*[-*]\s*(RD-\d+)\s*:\s*(.+)$/gm)].map((m) => ({
  id: m[1],
  text: m[2].trim(),
}));
if (criteria.length === 0) {
  console.error("No RD-NN acceptance criteria found in the Issue body.");
  process.exit(1);
}

const tag = (id) => `[#${issue} ${id}]`;
const PASS = /^\s*(?:✔|ok \d+ -)\s*(.*)$/;
const FAIL = /^\s*(?:✖|not ok \d+ -)\s*(.*)$/;
// The unit-test reporter repeats failures in a summary; count each title once.
const clean = (t) => t.replace(/\s*\(\d+(?:\.\d+)?ms\)\s*$/, "").trim();

let bad = false;
const rows = ["| Criterion | What it requires | Test evidence | Result |", "|---|---|---|---|"];
for (const c of criteria) {
  const pass = new Set();
  const fail = new Set();
  for (const line of log.split("\n")) {
    if (!line.includes(tag(c.id))) continue;
    const f = FAIL.exec(line);
    const p = PASS.exec(line);
    if (f) fail.add(clean(f[1]));
    else if (p) pass.add(clean(p[1]));
  }
  const ok = pass.size > 0 && fail.size === 0;
  if (!ok) bad = true;
  const names = [...pass, ...fail].map((t) => `\`${t.replace(/\|/g, "\\|")}\``).join("<br>");
  rows.push(
    `| ${c.id} | ${c.text.replace(/\|/g, "\\|")} | ${names || "_no test found_"} | ${ok ? "PASS" : fail.size ? "FAIL" : "NO TEST"} |`,
  );
}
console.log(rows.join("\n"));
process.exit(bad ? 1 : 0);
