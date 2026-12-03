import type { Command } from "commander";
import { bundledSkills } from "../skills.js";

const guidance = `Load a skill's instructions to learn how to use it:
  vanta skills read --name <name>
You can load multiple skills; each call returns one skill's instructions and
references. Follow the loaded instructions when carrying out the task.
To describe a skill, use its catalog description instead of loading it.`;

export function registerSkillsCommand(program: Command): void {
  const skills = program
    .command("skills")
    .description("Load skill instructions for a task")
    .addHelpText("after", `\n${guidance}`);

  skills
    .command("list")
    .description("List available skills and when to use them")
    .action(() => {
      console.log(`${guidance}\n\nAvailable skills:\n`);
      for (const skill of bundledSkills) {
        console.log(`${skill.name}\n  ${skill.description}\n`);
      }
    });

  skills
    .command("read")
    .description("Read a skill's full instructions and bundled references")
    .requiredOption("--name <name>", "Skill name from vanta skills list")
    .addHelpText(
      "after",
      "\nExample:\n  vanta skills read --name test-remediation-digest\n\nPrints Markdown instructions; does not execute a workflow or call the API.",
    )
    .action((options: { name: string }) => {
      const skill = bundledSkills.find((entry) => entry.name === options.name);
      if (!skill) {
        throw new Error(
          `Unknown skill ${JSON.stringify(options.name)}. Run "vanta skills list" to see available names.`,
        );
      }
      console.log(skill.content.trimEnd());
      for (const reference of skill.references) {
        console.log(
          `\n# Bundled reference: ${reference.path}\n\n${reference.content.trimEnd()}`,
        );
      }
    });
}
