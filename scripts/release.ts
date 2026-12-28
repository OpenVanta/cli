/**
 * Tags the latest commit on main with the next version and pushes the tag,
 * which starts the Release workflow (build, sign, publish).
 *
 * Usage:
 *   pnpm release <patch|minor|major> [--dry-run] [--yes]
 *
 * --dry-run  show what would be tagged and stop
 * --yes      skip the confirmation prompt
 */
import { spawnSync } from "node:child_process";
import { createInterface } from "node:readline/promises";

const REPO = "OpenVanta/cli";
const BUMPS = ["patch", "minor", "major"] as const;
type Bump = (typeof BUMPS)[number];

function git(...args: string[]): string {
  const result = spawnSync("git", args, { encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed:\n${result.stderr.trim()}`);
  }
  return result.stdout.trim();
}

function fail(message: string): never {
  console.error(`error: ${message}`);
  process.exit(1);
}

/** The remote that points at OpenVanta/cli, whatever it is named locally. */
function findRemote(): string {
  const remotes = git("remote", "-v").split("\n");
  const match = remotes.find((line) =>
    new RegExp(`[:/]${REPO}(\\.git)?\\s`, "i").test(line),
  );
  if (!match) fail(`no git remote points at ${REPO}`);
  return match.split(/\s+/)[0];
}

type Version = [number, number, number];

function parseVersion(tag: string): Version | undefined {
  const match = /^v(\d+)\.(\d+)\.(\d+)$/.exec(tag);
  return match
    ? [Number(match[1]), Number(match[2]), Number(match[3])]
    : undefined;
}

function bump([major, minor, patch]: Version, kind: Bump): Version {
  if (kind === "major") return [major + 1, 0, 0];
  if (kind === "minor") return [major, minor + 1, 0];
  return [major, minor, patch + 1];
}

/** Returns CI's state for the commit, or why it couldn't be checked. */
function ciState(
  sha: string,
): "success" | "pending" | "failure" | "no-gh" | "no-runs" {
  const result = spawnSync(
    "gh",
    [
      "run",
      "list",
      "--repo",
      `github.com/${REPO}`,
      "--workflow",
      "ci.yml",
      "--commit",
      sha,
      "--branch",
      "main",
      "--event",
      "push",
      "--json",
      "status,conclusion",
    ],
    { encoding: "utf8" },
  );
  if (result.error || result.status !== 0) return "no-gh";
  const runs = JSON.parse(result.stdout) as {
    status: string;
    conclusion: string;
  }[];
  if (runs.length === 0) return "no-runs";
  if (
    runs.some(
      (run) => run.status === "completed" && run.conclusion === "success",
    )
  )
    return "success";
  if (runs.some((run) => run.status !== "completed")) return "pending";
  return "failure";
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const kind = args.find((arg) => !arg.startsWith("--"));
  const dryRun = args.includes("--dry-run");
  const yes = args.includes("--yes");
  const unknown = args.filter(
    (arg) => arg.startsWith("--") && arg !== "--dry-run" && arg !== "--yes",
  );
  if (!kind || !BUMPS.includes(kind as Bump) || unknown.length > 0) {
    fail("usage: pnpm release <patch|minor|major> [--dry-run] [--yes]");
  }

  const remote = findRemote();
  const mainRef = `refs/remotes/${remote}/main`;
  git("fetch", "--quiet", "--tags", remote, `+refs/heads/main:${mainRef}`);
  const sha = git("rev-parse", "--verify", `${mainRef}^{commit}`);

  // Verify the fetched tip independently of the local remote configuration.
  const tip = spawnSync(
    "gh",
    [
      "api",
      "--hostname",
      "github.com",
      `repos/${REPO}/git/ref/heads/main`,
      "--jq",
      ".object.sha",
    ],
    { encoding: "utf8" },
  );
  if (tip.error || tip.status !== 0 || !tip.stdout.trim())
    fail("Could not verify main. Check gh installation and authentication.");
  if (sha !== tip.stdout.trim())
    fail(
      `Fetched ${remote}/main differs from ${REPO} main. Check the remote and retry.`,
    );

  const tags = git("tag", "--list", "v*").split("\n").filter(Boolean);
  const onHead = git("tag", "--points-at", sha)
    .split("\n")
    .filter(parseVersion);
  if (onHead.length > 0) {
    fail(
      `${remote}/main (${sha.slice(0, 7)}) is already tagged ${onHead.join(", ")}`,
    );
  }

  const versions = tags
    .map((tag) => ({ tag, version: parseVersion(tag) }))
    .filter(
      (entry): entry is { tag: string; version: Version } => !!entry.version,
    )
    .sort(
      (a, b) =>
        a.version[0] - b.version[0] ||
        a.version[1] - b.version[1] ||
        a.version[2] - b.version[2],
    );
  const latest = versions.at(-1);
  const next = `v${bump(latest?.version ?? [0, 0, 0], kind as Bump).join(".")}`;

  const changes = git(
    "log",
    "--first-parent",
    "--format=%s",
    latest ? `${latest.tag}..${sha}` : sha,
  )
    .split("\n")
    .filter(Boolean);

  console.log(`Latest release: ${latest?.tag ?? "none"}`);
  console.log(`Next release:   ${next} on ${remote}/main (${sha.slice(0, 7)})`);
  console.log(`\nChanges since ${latest?.tag ?? "the first commit"}:`);
  for (const change of changes) console.log(`  - ${change}`);

  const ci = ciState(sha);
  if (ci === "failure")
    fail(`CI failed on ${sha.slice(0, 7)}; fix main before releasing`);
  if (ci === "pending")
    fail(`CI is still running on ${sha.slice(0, 7)}; try again when it passes`);
  if (ci === "no-gh")
    fail("Could not check CI. Check gh installation and authentication.");
  if (ci !== "success")
    fail(`No push CI run found on main for ${sha.slice(0, 7)} on ${REPO}`);

  if (dryRun) {
    console.log("\nDry run: no tag created.");
    return;
  }

  if (!yes) {
    const prompt = createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    const answer = await prompt.question(`\nTag and release ${next}? [y/N] `);
    prompt.close();
    if (!/^y(es)?$/i.test(answer.trim())) {
      console.log("Cancelled.");
      return;
    }
  }

  git("tag", "-a", next, "-m", `Release ${next}`, sha);
  try {
    git("push", "--quiet", remote, `refs/tags/${next}`);
  } catch (error) {
    git("tag", "-d", next);
    throw error;
  }
  console.log(`\nPushed ${next}. The Release workflow is building it:`);
  console.log(`  https://github.com/${REPO}/actions/workflows/release.yml`);
}

main().catch((error: unknown) => {
  fail(error instanceof Error ? error.message : String(error));
});
