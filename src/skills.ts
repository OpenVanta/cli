import { parse } from "yaml";
import computerSecurity from "../skills/computer-security-blocker-explainer/SKILL.md";
import controlTesting from "../skills/control-testing-procedures/SKILL.md";
import personnel from "../skills/personnel-report/SKILL.md";
import mitigatingControls from "../skills/suggest-mitigating-controls/SKILL.md";
import riskScenarios from "../skills/suggest-risk-scenarios/SKILL.md";
import taxonomy from "../skills/suggest-risk-scenarios/references/scenario-taxonomy.md";
import remediation from "../skills/test-remediation-digest/SKILL.md";
import fixStyle from "../skills/test-remediation-digest/references/how-to-fix-style.md";
import unassignedControls from "../skills/unassigned-controls-report/SKILL.md";
import vanta from "../skills/vanta/SKILL.md";
import vulnerabilityTriage from "../skills/weekly-vulnerability-triage/SKILL.md";

type SkillSource = {
  content: string;
  references?: { path: string; content: string }[];
};

export const bundledSkills = (
  [
    { content: computerSecurity },
    { content: controlTesting },
    { content: personnel },
    { content: mitigatingControls },
    {
      content: riskScenarios,
      references: [
        { path: "references/scenario-taxonomy.md", content: taxonomy },
      ],
    },
    {
      content: remediation,
      references: [
        { path: "references/how-to-fix-style.md", content: fixStyle },
      ],
    },
    { content: unassignedControls },
    { content: vanta },
    { content: vulnerabilityTriage },
  ] satisfies SkillSource[]
).map(({ content, references = [] }) => {
  const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(content);
  if (!frontmatter) throw new Error("Missing skill frontmatter");
  const metadata = parse(frontmatter[1]);
  if (
    typeof metadata?.name !== "string" ||
    typeof metadata?.description !== "string"
  ) {
    throw new Error("Invalid skill name or description");
  }
  return {
    name: metadata.name,
    description: metadata.description.trim(),
    content,
    references,
  };
});
