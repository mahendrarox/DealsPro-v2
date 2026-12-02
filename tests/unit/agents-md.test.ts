/** Acceptance tests for AGENTS.md (Issue #27). */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const text = readFileSync(resolve(import.meta.dirname, "../../AGENTS.md"), "utf8");

describe("AGENTS.md", () => {
  it("[#27 RD-01] exists at the repo root with sections 1-5", () => {
    for (const h of [
      "## 1. Issue-to-PR Contract Check",
      "## 2. HelloDrop Invariants & Edge Cases",
      "## 3. Severity Bar (P0 / P1 vs. Minor)",
      "## 4. Scout citation rule",
      "## 5. Output Format",
    ]) assert.ok(text.includes(h), h);
    assert.ok(text.startsWith("# AGENTS.md — Independent Verification & Validation (IVV) Rules"));
  });

  it("[#27 RD-02] P2 wording matches the standing rule", () => {
    assert.ok(text.includes(
      "**P2:** Fix before merge when inexpensive or relevant, else record an Issue with an owner. Confirmed P0/P1 cannot be deferred to merge; only the founder authorizes a P0/P1 rejection or deferral.",
    ));
  });

  it("[#27 RD-03] Scout citation rule is present", () => {
    assert.ok(text.includes(
      "Every fact in a shortlist — including pitch lines — cites its source URL, and the validator must reject uncited factual claims.",
    ));
  });
});
