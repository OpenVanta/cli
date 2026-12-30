import type { Command } from "commander";
import {
  listCustomAgents,
  createCustomAgent,
  listDataSubjectRequests,
  getDataSubjectRequest,
  submitImpactAssessmentForApproval,
} from "../generated/sdk.gen.js";
import type {
  CreateCustomAgentData,
  ListDataSubjectRequestsData,
  SubmitImpactAssessmentForApprovalData,
} from "../generated/types.gen.js";
import {
  addJsonFileOptions,
  collectString,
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
    .command("list-data-subject-requests")
    .description("List data subject requests")
    .option("--page-size <n>", "Number of results to return", (value) => {
      const size = Number(value);
      if (!/^[+-]?\d+$/.test(value) || !Number.isSafeInteger(size)) {
        throw new Error("invalid --page-size: expected an integer");
      }
      return size;
    })
    .option("--page-cursor <cursor>", "Pagination cursor")
    .option(
      "--q <query>",
      "Search by requester name or email. A number also matches requests whose display ID starts with it",
    )
    .option(
      "--status-matches-any <status>",
      "Filter to requests with any of these statuses: NEW, IN_PROGRESS, AWAITING_REQUESTER, COMPLETED, REJECTED (repeatable)",
      collectString,
      [] as string[],
    )
    .option(
      "--request-type-matches-any <type>",
      "Filter to requests exercising any of these privacy rights: RIGHT_TO_ACCESS, RIGHT_TO_RECTIFICATION, RIGHT_TO_OBJECTION, RIGHT_TO_KNOW, RIGHT_TO_RESTRICTION, RIGHT_TO_DELETION, RIGHT_TO_COMPLAIN (repeatable)",
      collectString,
      [] as string[],
    )
    .option(
      "--source-matches-any <source>",
      "Filter to requests received through any of these channels: PHONE, EMAIL, CHAT, ONLINE_FORM (repeatable)",
      collectString,
      [] as string[],
    )
    .option(
      "--relationship-matches-any <text>",
      "Filter to requests with any of these `relationship` values. Values must match exactly, including case (repeatable)",
      collectString,
      [] as string[],
    )
    .option(
      "--assignee-id-matches-any <id>",
      "Filter to requests assigned to any of these user IDs (repeatable)",
      collectString,
      [] as string[],
    )
    .option(
      "--due-after-date <timestamp>",
      "Filter to requests due at or after this time. Include a timezone; a date without a time means midnight UTC (ISO 8601 timestamp)",
    )
    .option(
      "--due-before-date <timestamp>",
      "Filter to requests due at or before this time. Include a timezone; a date without a time means midnight UTC, so use the end of the day to include that whole day (ISO 8601 timestamp)",
    )
    .action(
      async (opts: {
        pageSize?: number;
        pageCursor?: string;
        q?: string;
        statusMatchesAny: NonNullable<
          NonNullable<ListDataSubjectRequestsData["query"]>["statusMatchesAny"]
        >;
        requestTypeMatchesAny: NonNullable<
          NonNullable<
            ListDataSubjectRequestsData["query"]
          >["requestTypeMatchesAny"]
        >;
        sourceMatchesAny: NonNullable<
          NonNullable<ListDataSubjectRequestsData["query"]>["sourceMatchesAny"]
        >;
        relationshipMatchesAny: string[];
        assigneeIdMatchesAny: string[];
        dueAfterDate?: string;
        dueBeforeDate?: string;
      }) => {
        await runSdk(getFlags, (api) =>
          experimentalRequest("list-data-subject-requests", () =>
            listDataSubjectRequests({
              client: api.client,
              query: {
                pageSize: opts.pageSize,
                pageCursor: opts.pageCursor,
                q: opts.q,
                statusMatchesAny: opts.statusMatchesAny,
                requestTypeMatchesAny: opts.requestTypeMatchesAny,
                sourceMatchesAny: opts.sourceMatchesAny,
                relationshipMatchesAny: opts.relationshipMatchesAny,
                assigneeIdMatchesAny: opts.assigneeIdMatchesAny,
                dueAfterDate: opts.dueAfterDate,
                dueBeforeDate: opts.dueBeforeDate,
              },
            }),
          ),
        );
      },
    );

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
