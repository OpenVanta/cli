import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

test("release verifies the canonical main tip and its push CI before tagging", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "release-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const remote = join(cwd, "OpenVanta/cli.git");
  const env = {
    ...process.env,
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_ALLOW_PROTOCOL: "file",
  };
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd, env, encoding: "utf8" }).trim();
  git("init", "-q", "-b", "main", remote);
  const commit = (message: string) =>
    git(
      "-C",
      remote,
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.com",
      "commit",
      "-q",
      "--allow-empty",
      "-m",
      message,
    );
  commit("old");
  git("init", "-q", "-b", "main");
  git("remote", "add", "upstream", remote);
  git("fetch", "-q", "upstream");
  commit("new");
  const sha = git("-C", remote, "rev-parse", "HEAD");
  git("branch", "upstream/main", "refs/remotes/upstream/main");
  writeFileSync(
    join(cwd, "gh"),
    `#!/bin/sh
case "$*" in
  "api --hostname github.com repos/OpenVanta/cli/git/ref/heads/main --jq .object.sha") echo "$TIP" ;;
  "run list --repo github.com/OpenVanta/cli --workflow ci.yml --commit ${sha} --branch main --event push --json status,conclusion")
    [ "$RUNS" != unavailable ] || exit 1
    echo "$RUNS" ;;
  *) exit 2 ;;
esac
`,
    { mode: 0o755 },
  );
  const dryRun = (runs: string, tip = sha) =>
    spawnSync(
      process.execPath,
      [
        "--import",
        import.meta.resolve("tsx"),
        resolve("scripts/release.ts"),
        "patch",
        "--yes",
        "--dry-run",
      ],
      {
        cwd,
        encoding: "utf8",
        env: {
          ...env,
          PATH: cwd + ":" + process.env.PATH,
          TIP: tip,
          RUNS: runs,
        },
      },
    );
  const success = '[{"status":"completed","conclusion":"success"}]';
  const preview = dryRun(success);
  assert.equal(preview.status, 0, preview.stderr);
  assert.ok(preview.stdout.includes(sha.slice(0, 7)));
  git("branch", "-D", "upstream/main");
  git("update-ref", "refs/tags/upstream/main", sha + "^");
  const shadow = dryRun(success);
  assert.equal(shadow.status, 0, shadow.stderr);
  assert.match(dryRun(success, "0".repeat(40)).stderr, /differs/);
  for (const [runs, reason] of [
    ["[]", /No push CI run/],
    ["unavailable", /Could not check CI/],
    ['[{"status":"in_progress","conclusion":null}]', /still running/],
    ['[{"status":"completed","conclusion":"failure"}]', /CI failed/],
  ] as const) {
    const result = dryRun(runs);
    assert.equal(result.status, 1);
    assert.match(result.stderr, reason);
  }
  assert.equal(git("tag", "--list", "v*"), "");
});
