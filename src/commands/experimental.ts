import type { Command } from "commander";
import {
  listCustomAgents,
  createCustomAgent,
  getDataSubjectRequest,
  submitImpactAssessmentForApproval,
} from "../generated/sdk.gen.js";
import type {
  CreateCustomAgentData,
  SubmitImpactAssessmentForApprovalData,
} from "../generated/types.gen.js";
import {
  addJsonFileOptions,
  experimentalRequest,
  readJSONPayload,
  runSdk,
  type GetFlags,
} from "./helpers.js";

export function registerExperimentalCommand(
  program: Command,
  getFlags: GetFlags,
): void {
  const experimental = program
    .command("experimental")
    .description(
      "Experimental endpoints may change or be removed without notice",
    );

  experimental
    .command("list-custom-agents")
    .description("List custom agents")
    .option("--page-size <n>", "Number of results to return", (value) => {
      const size = Number(value);
      if (!/^[+-]?\d+$/.test(value) || !Number.isSafeInteger(size)) {
        throw new Error("invalid --page-size: expected an integer");
      }
      return size;
    })
    .option("--page-cursor <cursor>", "Pagination cursor")
    .action(async (opts) => {
      await runSdk(getFlags, (api) =>
        experimentalRequest("list-custom-agents", () =>
          listCustomAgents({
            client: api.client,
            query: { pageSize: opts.pageSize, pageCursor: opts.pageCursor },
          }),
        ),
      );
    });

  addJsonFileOptions(
    experimental
      .command("create-custom-agent")
      .description("Create a custom agent"),
  ).action(async (opts: { json?: string; file?: string }) => {
    const body = (await readJSONPayload(
      opts.json,
      opts.file,
    )) as CreateCustomAgentData["body"];
    await runSdk(getFlags, (api) =>
      experimentalRequest("create-custom-agent", () =>
        createCustomAgent({ client: api.client, body }),
      ),
    );
  });

  experimental
    .command("get-data-subject-request")
    .description("Get a data subject request")
    .requiredOption("--data-subject-request-id <id>", "Data subject request ID")
    .action(async (opts: { dataSubjectRequestId: string }) => {
      await runSdk(getFlags, (api) =>
        experimentalRequest("get-data-subject-request", () =>
          getDataSubjectRequest({
            client: api.client,
            path: { dataSubjectRequestId: opts.dataSubjectRequestId },
          }),
        ),
      );
    });

  addJsonFileOptions(
    experimental
      .command("submit-impact-assessment-for-approval")
      .description("Submit an impact assessment for approval")
      .requiredOption("--impact-assessment-id <id>", "Impact assessment ID"),
  ).action(
    async (opts: {
      impactAssessmentId: string;
      json?: string;
      file?: string;
    }) => {
      const body = (await readJSONPayload(
        opts.json,
        opts.file,
      )) as SubmitImpactAssessmentForApprovalData["body"];
      await runSdk(getFlags, (api) =>
        experimentalRequest("submit-impact-assessment-for-approval", () =>
          submitImpactAssessmentForApproval({
            client: api.client,
            path: { impactAssessmentId: opts.impactAssessmentId },
            body,
          }),
        ),
      );
    },
  );
}
