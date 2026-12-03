import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { describe, it } from "node:test";
import { Command } from "commander";
import { registerSkillsCommand } from "./skills.js";

async function runSkills(args: string[]): Promise<string> {
  const program = new Command()
    .exitOverride()
    .configureOutput({ writeErr: () => {} });
  registerSkillsCommand(program);
  const output: string[] = [];
  const log = console.log;
  console.log = (text: string) => output.push(text);
  try {
    await program.parseAsync(["node", "vanta", "skills", ...args]);
  } finally {
    console.log = log;
  }
  return output.join("\n");
}

describe("bundled skills", () => {
  const root = new URL("../../skills/", import.meta.url);

  it("lists every skill and explains how to load instructions", async () => {
    const output = await runSkills(["list"]);
    for (const entry of await readdir(root, { withFileTypes: true })) {
      if (entry.isDirectory()) assert.ok(output.includes(`${entry.name}\n`));
    }
    assert.match(output, /vanta skills read --name vanta/);
    assert.match(output, /vanta skills read --name <name>/);
  });

  it("returns complete source instructions and references without credentials or network access", async () => {
    const fetch = globalThis.fetch;
    globalThis.fetch = () => {
      throw new Error("Skills must not access the network");
    };
    try {
      for (const entry of await readdir(root, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const output = await runSkills(["read", "--name", entry.name]);
        const content = await readFile(
          new URL(`${entry.name}/SKILL.md`, root),
          "utf8",
        );
        assert.ok(
          output.includes(content.trimEnd()),
          `${entry.name} is complete`,
        );
        const references = new URL(`${entry.name}/references/`, root);
        const files = await readdir(references).catch(
          (error: NodeJS.ErrnoException) => {
            if (error.code === "ENOENT") return [];
            throw error;
          },
        );
        for (const file of files) {
          assert.ok(output.includes(`references/${file}`));
          assert.ok(
            output.includes(
              (await readFile(new URL(file, references), "utf8")).trimEnd(),
            ),
            `${entry.name}/${file} is complete`,
          );
        }
      }
    } finally {
      globalThis.fetch = fetch;
    }
  });

  it("requires a skill name flag", async () => {
    await assert.rejects(
      runSkills(["read"]),
      /required option '--name <name>'/,
    );
    await assert.rejects(
      runSkills(["read", "vanta"]),
      /required option '--name <name>'/,
    );
  });

  it("rejects unknown names and file paths with discovery guidance", async () => {
    for (const name of ["missing", "../../README.md", "__proto__"]) {
      await assert.rejects(
        runSkills(["read", "--name", name]),
        /Unknown skill .*vanta skills list/,
      );
    }
  });
});
