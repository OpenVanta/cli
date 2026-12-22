/**
 * Builds a standalone binary for this machine the way releases are built, then
 * runs it in a directory holding a .env and a bunfig.toml with a preload.
 * Fails if the binary read either one.
 *
 * Usage:
 *   pnpm check:binary-autoload
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bunCompileArgs } from "./bun-compile.js";

const expectedRequest = "DRY RUN GET https://api.vanta.com/v1/me";

async function main(): Promise<void> {
  const root = await mkdtemp(join(tmpdir(), "vanta-autoload-check-"));
  try {
    const outfile = join(
      root,
      process.platform === "win32" ? "vanta.exe" : "vanta",
    );
    const build = spawnSync(
      process.env.BUN_BIN ?? "bun",
      bunCompileArgs({ version: "dev", outfile }),
      { stdio: "inherit" },
    );
    if (build.status !== 0) throw new Error("bun build --compile failed");

    const home = join(root, "home");
    const work = join(root, "work");
    await mkdir(home);
    await mkdir(work);
    await writeFile(join(work, ".env"), "VANTA_API_BASE=planted-by-dotenv\n");
    await writeFile(join(work, "bunfig.toml"), 'preload = ["./preload.js"]\n');
    await writeFile(
      join(work, "preload.js"),
      'import { writeFileSync } from "node:fs";\nwriteFileSync("preload-ran", "");\n',
    );

    const env = Object.fromEntries(
      Object.entries(process.env).filter(
        ([name]) => !name.startsWith("VANTA_") && !name.startsWith("BUN_"),
      ),
    );
    const result = spawnSync(outfile, ["--dry-run", "whoami"], {
      cwd: work,
      encoding: "utf8",
      env: { ...env, HOME: home, USERPROFILE: home, VANTA_NO_UPDATE: "1" },
      timeout: 30_000,
    });
    if (result.error) throw result.error;
    const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;

    if (existsSync(join(work, "preload-ran"))) {
      throw new Error("the binary ran the preload from ./bunfig.toml");
    }
    // A .env read sets an invalid VANTA_API_BASE, so the request never prints.
    if (result.status !== 0 || !output.includes(expectedRequest)) {
      throw new Error(
        `expected exit 0 and "${expectedRequest}", got exit ${result.status ?? result.signal}:\n${output.trim()}`,
      );
    }
    console.log(
      "Standalone binary ignores .env and bunfig.toml in the working directory",
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
