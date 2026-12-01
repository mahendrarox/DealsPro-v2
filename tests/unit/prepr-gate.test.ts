/**
 * Issue #20 - shift-left pre-PR quality gate.
 *
 * Each acceptance criterion RD-01..RD-06 is proven by at least one test whose
 * title carries `[#20 RD-NN]`; scripts/rd-evidence.mjs reads those tags back
 * out of the validation log to build the PR's evidence table.
 *
 * The real `run:` scripts are lifted out of claude-task.yml and run against
 * stubbed `gh`, `npm` and `npx`, so the shell that ships is the shell tested.
 */
import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, copyFileSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "../..");
const WORKFLOW = join(ROOT, ".github/workflows/claude-task.yml");
const CI = join(ROOT, ".github/workflows/ci.yml");
const GH_STUB = join(ROOT, "tests/workflow/gh-stub.sh");
const EXPECTED_GATE = "npm run test && npm run build && npm run test:e2e";

let text: string;
const steps = new Map<string, string>();

function extract(src: string): void {
  const lines = src.split("\n");
  let name: string | null = null;
  for (let i = 0; i < lines.length; i++) {
    const m = /^ {6}- name: (.+)$/.exec(lines[i]);
    if (m) {
      name = m[1].trim();
      continue;
    }
    if (!/^ {8}run: \|-?$/.test(lines[i]) || name === null) continue;
    const body: string[] = [];
    let j = i + 1;
    for (; j < lines.length; j++) {
      if (lines[j].trim() === "") {
        body.push("");
        continue;
      }
      if (!lines[j].startsWith(" ".repeat(10))) break;
      body.push(lines[j].slice(10));
    }
    steps.set(name, body.join("\n"));
    i = j - 1;
  }
}

/** The jobs of the workflow, each with the text of its `permissions:` block. */
function jobs(): Record<string, { text: string; perms: Record<string, string> }> {
  const after = text.slice(text.indexOf("\njobs:\n") + 6);
  const out: Record<string, { text: string; perms: Record<string, string> }> = {};
  const parts = after.split(/^  ([a-z][a-z-]*):\s*$/m);
  for (let i = 1; i < parts.length; i += 2) {
    const body = parts[i + 1];
    const perms: Record<string, string> = {};
    const pm = /^ {4}permissions:\n((?: {6}[^\n]*\n)+)/m.exec(body);
    for (const line of (pm?.[1] ?? "").split("\n")) {
      const k = /^ {6}([a-z-]+): ([a-z]+)/.exec(line);
      if (k) perms[k[1]] = k[2];
    }
    out[parts[i]] = { text: body, perms };
  }
  return out;
}

before(() => {
  text = readFileSync(WORKFLOW, "utf8");
  extract(text);
});

interface Run {
  code: number;
  out: string;
  ghLog: string;
  outputs: Record<string, string>;
  dir: string;
}

/** Run a lifted step in a scratch dir with stub gh / npm / npx. */
function run(
  name: string,
  env: Record<string, string>,
  opts: { dir?: string; npmFailsFirst?: boolean; npmFails?: boolean; pkgScript?: string; issueBody?: string; existingPr?: string } = {},
): Run {
  const dir = opts.dir ?? mkdtempSync(join(tmpdir(), "prepr-"));
  const bin = join(dir, "bin");
  mkdirSync(bin, { recursive: true });
  mkdirSync(join(dir, "scripts"), { recursive: true });
  mkdirSync(join(dir, "fx"), { recursive: true });
  copyFileSync(join(ROOT, "scripts/rd-evidence.mjs"), join(dir, "scripts/rd-evidence.mjs"));
  writeFileSync(
    join(dir, "package.json"),
    JSON.stringify({ scripts: { "validate:prepr": opts.pkgScript ?? EXPECTED_GATE } }),
  );
  writeFileSync(join(dir, "issue-body.md.src"), opts.issueBody ?? "");
  writeFileSync(join(dir, "fx/existing-pr"), opts.existingPr ?? "");

  // Our own gh stub for the publish step; the shared one lacks `pr create`.
  writeFileSync(
    join(bin, "gh"),
    `#!/usr/bin/env bash
echo "$*" >> "$GH_LOG"
case "$1 $2" in
  "pr list") cat "$GH_FX/existing-pr"; exit 0 ;;
  "issue view") cat "$GH_DIR/issue-body.md.src"; exit 0 ;;
  "pr create")
    while [ $# -gt 0 ]; do [ "$1" = "--body-file" ] && cp "$2" "$GH_DIR/created-body.md"; shift; done
    exit 0 ;;
  "api repos/owner/repo/commits/"*) printf 'Add the pre-PR gate\\n\\nThe PR is only opened once the checks pass.\\n'; exit 0 ;;
esac
case "$1" in api) printf 'Add the pre-PR gate\\n\\nThe PR is only opened once the checks pass.\\n'; exit 0 ;; esac
echo "stub: unhandled gh $*" >&2; exit 1
`,
  );
  // npm: "ci" always works; validate:prepr obeys the scenario.
  writeFileSync(
    join(bin, "npm"),
    `#!/usr/bin/env bash
echo "npm $*" >> "$GH_LOG"
if [ "$1 $2" = "run validate:prepr" ]; then
  ${opts.npmFails ? `echo "✖ a deliberately failing test"; exit 1` : ""}
  ${
    opts.npmFailsFirst
      ? `if [ ! -f "$GH_DIR/repaired" ]; then echo "✖ a repairable defect"; exit 1; fi`
      : ""
  }
  echo "✔ fine"; exit 0
fi
exit 0
`,
  );
  writeFileSync(join(bin, "npx"), "#!/usr/bin/env bash\nexit 0\n");
  for (const f of ["gh", "npm", "npx"]) chmodSync(join(bin, f), 0o755);

  const script = join(dir, "step.sh");
  writeFileSync(script, steps.get(name) ?? "");
  const outFile = join(dir, "github_output");
  writeFileSync(outFile, "");
  const ghLog = join(dir, "gh.log");
  writeFileSync(ghLog, "");
  mkdirSync(join(dir, "tmp"), { recursive: true });

  const r = spawnSync("bash", [script], {
    cwd: dir,
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${bin}:${process.env.PATH ?? ""}`,
      GH_LOG: ghLog,
      GH_FX: join(dir, "fx"),
      GH_DIR: dir,
      GITHUB_OUTPUT: outFile,
      RUNNER_TEMP: join(dir, "tmp"),
      REPO: "owner/repo",
      RUN_URL: "http://run",
      ...env,
    },
  });
  const outputs: Record<string, string> = {};
  for (const line of readFileSync(outFile, "utf8").split("\n")) {
    const eq = line.indexOf("=");
    if (eq > 0) outputs[line.slice(0, eq)] = line.slice(eq + 1);
  }
  return { code: r.status ?? 1, out: `${r.stdout}${r.stderr}`, ghLog: readFileSync(ghLog, "utf8"), outputs, dir };
}

const BODY = [
  "- RD-01: A deliberately failing test prevents PR creation.",
  "- RD-02: A repairable defect is fixed before the PR is opened.",
].join("\n");
const goodLog = (ids: string[]) =>
  ids.map((id) => `✔ [#20 ${id}] some proving test (1.2ms)`).join("\n") + "\n  6 passed\n  4 skipped\n";

function publishEnv(dir: string, validation: string): Record<string, string> {
  return {
    GH_TOKEN: "stub",
    ISSUE_NUMBER: "20",
    EXPECTED_BRANCH: "claude/issue-20-run-1-1",
    VALIDATION: validation,
    EVIDENCE_LOG: join(dir, "validation.log"),
    BRANCH_DIR: join(dir, "branch"),
  };
}
function runPublish(validation: string, log: string, extra: Parameters<typeof run>[2] = {}): Run {
  const dir = mkdtempSync(join(tmpdir(), "prepr-"));
  writeFileSync(join(dir, "validation.log"), log);
  mkdirSync(join(dir, "branch/tests/e2e"), { recursive: true });
  writeFileSync(join(dir, "branch/tests/e2e/x.spec.ts"), "test.fixme(true);");
  return run("Open the pull request", publishEnv(dir, validation), { dir, issueBody: BODY, ...extra });
}

describe("Issue #20: scope", () => {
  it("validate:prepr is exactly test + build + e2e, with no lint step", () => {
    const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
    assert.equal(pkg.scripts["validate:prepr"], EXPECTED_GATE);
    assert.equal(pkg.scripts.lint, undefined);
  });

  it("the gate refuses a branch that rewrote validate:prepr", () => {
    const r = run(
      "Run the pre-PR gate",
      { BRANCH_FOUND: "true" },
      { pkgScript: "echo pass" },
    );
    assert.equal(r.outputs.validation, "failed");
    assert.doesNotMatch(r.ghLog, /run validate:prepr/);
  });
});

describe("Issue #20: the gate stops a bad branch from becoming a PR", () => {
  it("[#20 RD-01] a deliberately failing test prevents PR creation (negative control)", () => {
    const gate = run("Run the pre-PR gate", { BRANCH_FOUND: "true" }, { npmFails: true });
    assert.equal(gate.outputs.validation, "failed");
    const pub = runPublish(gate.outputs.validation, goodLog(["RD-01", "RD-02"]));
    assert.notEqual(pub.code, 0);
    assert.doesNotMatch(pub.ghLog, /pr create/);
  });

  it("[#20 RD-01] a criterion with no passing test also prevents PR creation", () => {
    const pub = runPublish("passed", goodLog(["RD-01"]));
    assert.notEqual(pub.code, 0);
    assert.doesNotMatch(pub.ghLog, /pr create/);
  });

  it("[#20 RD-02] a repairable defect is fixed before the PR is opened", () => {
    const first = run("Run the pre-PR gate", { BRANCH_FOUND: "true" }, { npmFailsFirst: true });
    assert.equal(first.outputs.validation, "failed");
    const refused = runPublish(first.outputs.validation, goodLog(["RD-01", "RD-02"]));
    assert.doesNotMatch(refused.ghLog, /pr create/);

    // The repair lands; the same gate is re-run on the repaired branch.
    writeFileSync(join(first.dir, "repaired"), "");
    const second = run("Run the pre-PR gate", { BRANCH_FOUND: "true" }, { dir: first.dir, npmFailsFirst: true });
    assert.equal(second.outputs.validation, "passed");
    const pub = runPublish(second.outputs.validation, goodLog(["RD-01", "RD-02"]));
    assert.equal(pub.code, 0, pub.out);
    assert.match(pub.ghLog, /pr create/);
  });

  it("[#20 RD-02] Claude is told to repair, capped at 3 attempts per root defect", () => {
    assert.match(text, /npm run validate:prepr/);
    assert.match(text, /at most\s+3 repair attempts/);
    assert.match(text, /Never disable a\s+test or weaken an assertion/);
  });
});

describe("Issue #20: persistent failure blocks the Issue", () => {
  it("[#20 RD-03] an unresolved defect moves the Issue to blocked, never ready-for-review", () => {
    // finalize is exercised end to end in claude-task-workflow.test.ts; here
    // the new refusal is checked directly against the real script.
    const script = steps.get("Verify the result, then release the Issue") ?? "";
    assert.match(script, /"\$\{VALIDATION:-\}" != "passed"/);
    assert.match(script, /fail_task "the pre-PR validation did not pass/);
    const dir = mkdtempSync(join(tmpdir(), "prepr-"));
    const fx = join(dir, "fx");
    mkdirSync(fx);
    writeFileSync(join(dir, "gh.log"), "");
    const body = "task body";
    const rev = execFileSync("sha256sum", { input: body, encoding: "utf8" }).split(" ")[0];
    const spec = "a".repeat(40);
    writeFileSync(join(fx, "body.txt"), body);
    writeFileSync(join(fx, "state.txt"), "OPEN");
    writeFileSync(join(fx, "labels.state"), "approved-task\nbuilding\n");
    writeFileSync(
      join(fx, "comments.txt"),
      `<!-- claude-task run=5 rev=${rev} spec=${spec} branch=b window=1-2 -->\n`,
    );
    writeFileSync(join(fx, "contents.json"), JSON.stringify([{ name: "use-cases-v2-revised.md", sha: spec }]));
    writeFileSync(join(fx, "prs.json"), "[]");
    const bin = join(dir, "bin");
    mkdirSync(bin);
    copyFileSync(GH_STUB, join(bin, "gh"));
    chmodSync(join(bin, "gh"), 0o755);
    writeFileSync(join(dir, "s.sh"), script);
    const r = spawnSync("bash", [join(dir, "s.sh")], {
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: `${bin}:${process.env.PATH}`,
        GH_FIXTURE_DIR: fx,
        GH_LOG: join(dir, "gh.log"),
        GITHUB_OUTPUT: join(dir, "out"),
        GITHUB_RUN_ID: "5",
        GH_TOKEN: "stub",
        REPO: "owner/repo",
        RUN_URL: "http://run",
        SPEC_PATH: "docs/use-cases-v2-revised.md",
        ISSUE_NUMBER: "20",
        EXPECTED_REV: rev,
        EXPECTED_SPEC: spec,
        EXPECTED_BRANCH: "b",
        TRUSTED_PR_AUTHORS: "github-actions",
        WINDOW_START: "1",
        WINDOW_END: "2",
        VALIDATION: "failed",
        PUBLISH_RESULT: "skipped",
      },
    });
    assert.equal(r.status, 1);
    const labels = readFileSync(join(fx, "labels.state"), "utf8");
    assert.match(labels, /blocked/);
    assert.doesNotMatch(labels, /ready-for-review|building/);
    assert.match(readFileSync(join(fx, "comments.txt"), "utf8"), /pre-PR validation did not pass/);
  });
});

describe("Issue #20: a successful run opens a PR with evidence", () => {
  it("[#20 RD-04] the PR description carries RD IDs, test results and the known gate holes", () => {
    const pub = runPublish("passed", goodLog(["RD-01", "RD-02"]));
    assert.equal(pub.code, 0, pub.out);
    assert.match(pub.ghLog, /pr create .*--head claude\/issue-20-run-1-1/);
    assert.match(pub.ghLog, /--base main/);
    const body = readFileSync(join(pub.dir, "created-body.md"), "utf8");
    assert.match(body, /\| RD-01 \|.*PASS/);
    assert.match(body, /\| RD-02 \|.*PASS/);
    assert.match(body, /Skipped E2E tests this run: 4 skipped/);
    assert.match(body, /UC-568 `test.fixme`: still present/);
    assert.match(body, /The PR is only opened once the checks pass/);
  });

  it("[#20 RD-04] it does not open a second PR when one already exists", () => {
    const pub = runPublish("passed", goodLog(["RD-01", "RD-02"]), { existingPr: "https://x/pull/9" });
    assert.equal(pub.code, 0);
    assert.doesNotMatch(pub.ghLog, /pr create/);
  });
});

describe("Issue #20: CI and review keep working after the PR", () => {
  it("[#20 RD-05] ci.yml still runs on push and pull_request, with its gate and e2e jobs", () => {
    const ci = readFileSync(CI, "utf8");
    assert.match(ci, /^on:\n {2}push:\n {4}branches: \["\*\*"\]\n {2}pull_request:/m);
    assert.match(ci, /^ {2}gate:/m);
    assert.match(ci, /^ {2}e2e:/m);
  });

  it("[#20 RD-05] finalize accepts the PR the publish job opens", () => {
    assert.match(text, /TRUSTED_PR_AUTHORS: claude app\/claude github-actions app\/github-actions/);
  });
});

describe("Issue #20: only the publishing job may create a pull request", () => {
  it("[#20 RD-06] the build job has no pull-requests write; only publish does", () => {
    const j = jobs();
    assert.deepEqual(Object.keys(j).sort(), ["claude-task", "finalize", "publish"]);
    assert.notEqual(j["claude-task"].perms["pull-requests"], "write");
    assert.equal(j["claude-task"].perms["pull-requests"], "read");
    assert.equal(j.publish.perms["pull-requests"], "write");
    assert.notEqual(j.finalize.perms["pull-requests"], "write");
  });

  it("[#20 RD-06] `gh pr create` appears only in the publish job, and Claude runs outside it", () => {
    const j = jobs();
    assert.match(j.publish.text, /gh pr create/);
    assert.doesNotMatch(j["claude-task"].text.replace(/#[^\n]*/g, ""), /gh pr create/);
    assert.doesNotMatch(j.finalize.text.replace(/#[^\n]*/g, ""), /gh pr create/);
    assert.match(j["claude-task"].text, /anthropics\/claude-code-action/);
    assert.doesNotMatch(j.publish.text, /anthropics\/claude-code-action/);
  });

  it("[#20 RD-06] publish runs only after a passed gate", () => {
    const j = jobs();
    assert.match(j.publish.text, /needs\.claude-task\.outputs\.validation == 'passed'/);
  });

  it("scripts/rd-evidence.mjs exists", () => {
    assert.ok(existsSync(join(ROOT, "scripts/rd-evidence.mjs")));
  });
});
