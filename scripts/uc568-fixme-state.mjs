#!/usr/bin/env node
/**
 * Is the UC-568 claim-budget assertion still marked `test.fixme`?
 *
 *   node scripts/uc568-fixme-state.mjs --file <spec> [--test <name>]
 *
 * Prints exactly one word on stdout:
 *
 *   present       the named test exists and carries `test.fixme(`
 *   absent        the named test exists and no longer carries it
 *   test-missing  the file exists but the named test does not
 *   file-missing  the spec file is not there
 *
 * NARROW ON PURPOSE. The publisher used to run
 *
 *     grep -rqE 'test\.fixme\(' tests/e2e
 *
 * so ANY `test.fixme(` anywhere under tests/e2e made the pull request state
 * that the UC-568 budget assertion was still pending. An unrelated future
 * fixme would have produced a false UC-568 statement (Issue #20 review,
 * defect 4). This reads the named test's own block and nothing else.
 *
 * The spec file is DATA here: it is read as text, never imported or executed.
 */
import { readFileSync, existsSync } from "node:fs";

const arg = (n) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const file = arg("file");
const testName = arg("test") ?? "test_uc568_claim_interactive_within_2s_on_throttled_4g";
if (!file) {
  console.error("usage: uc568-fixme-state.mjs --file FILE [--test NAME]");
  process.exit(2);
}

if (!existsSync(file)) {
  console.log("file-missing");
  process.exit(0);
}

const lines = readFileSync(file, "utf8").split("\n");
const declAt = lines.findIndex((l) => l.includes(testName));
if (declAt < 0) {
  console.log("test-missing");
  process.exit(0);
}

// The named test's block runs from its declaration to the next test
// declaration at the SAME nesting depth or shallower.
//
// Indentation is what separates the two, and it has to be: `test.fixme(` is
// the modifier we are looking for and it sits INSIDE the block, on its own
// line, so a boundary rule of "the next line starting with `test`" would end
// the block on the very line it exists to find. Deeper-indented lines are
// this test's body; a `test(` back at the declaration's own indent is the
// next sibling, and a fixme beyond it is not ours.
const indentOf = (l) => (/^(\s*)/.exec(l)?.[1] ?? "").length;
const depth = indentOf(lines[declAt]);
let end = lines.length;
for (let i = declAt + 1; i < lines.length; i++) {
  if (indentOf(lines[i]) <= depth && /^\s*test\b/.test(lines[i])) {
    end = i;
    break;
  }
}
const block = lines.slice(declAt, end).join("\n");

console.log(/test\s*\.\s*fixme\s*\(/.test(block) ? "present" : "absent");
