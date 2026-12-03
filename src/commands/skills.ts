import type { Command } from "commander";
import { bundledSkills } from "../generated/skills.js";

const guidance = `Skills are bundled instructions for agents, available offline without signing in.
Before working with Vanta, read the general CLI guidance:
  vanta skills read --name vanta
Then choose a workflow from the catalog and load its instructions:
  vanta skills read --name <name>
Follow the instructions for the user's task; reading a skill does not execute it.
Each read includes the full skill and any bundled references. Use command --help
to discover current flags before making API calls.`;

export function registerSkillsCommand(program: Command): void {
  const skills = program
    .command("skills")
    .description("Discover and read bundled instructions for agents")
    .addHelpText("after", `\n${guidance}`);

  skills
    .command("list")
    .description("List available skills and when to use them")
    .action(() => {
      console.log(`${guidance}\n`);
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
      if (skill.name !== "vanta") {
        console.log(
          'Read "vanta skills read --name vanta" first for shared CLI and credential guidance.\n',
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
