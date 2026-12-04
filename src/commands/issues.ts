import type { Command } from "commander";
import { list, getIssue } from "../generated/sdk.gen.js";
import type { ListData } from "../generated/types.gen.js";
import {
  addPaginationOptions,
  collectString,
  paginationQuery,
  parseOptionalBoolString,
  runSdk,
  type GetFlags,
} from "./helpers.js";

export function registerIssuesCommand(
  program: Command,
  getFlags: GetFlags,
): void {
  const issues = program.command("issues").description("Manage issues");

  addPaginationOptions(
    issues
      .command("list")
      .description("List issues")
      .option(
        "--search <query>",
        "Full-text search across issue title and description",
      )
      .option(
        "--readable-issue-id-matches-any <id>",
        "Filter to issues matching any of the provided readable issue IDs (repeatable)",
        collectString,
        [] as string[],
      )
      .option(
        "--status-matches-any <status>",
        "Filter to issues matching any of the provided statuses: NOT_STARTED, IN_PROGRESS, CLOSED (repeatable)",
        collectString,
        [] as string[],
      )
      .option(
        "--severity-matches-any <severity>",
        "Filter to issues matching any of the provided severities: CRITICAL, HIGH, MEDIUM, LOW, NO_SEVERITY (repeatable)",
        collectString,
        [] as string[],
      )
      .option(
        "--source-matches-any <source>",
        "Filter to issues matching any of the provided sources. Some values never apply to a given organization; requesting them returns 400: AUDIT, AUDIT_EXTERNAL, INCIDENT, EXTERNAL_PARTY, SELF_ASSESSMENT, VULNERABILITY_SCANNER, PENETRATION_TEST, SECURITY_ASSESSMENT, BUG_BOUNTY, THREAT_INTELLIGENCE, AUTOMATED_CONTROL_TESTING, MANUAL_ANALYSIS, SUPPLY_CHAIN_MONITORING, OTHER (repeatable)",
        collectString,
        [] as string[],
      )
      .option(
        "--type-matches-any <type>",
        "Filter to issues matching any of the provided types. Some values never apply to a given organization; requesting them returns 400: AREA_OF_CONCERN, MAJOR_NONCONFORMITY, MINOR_NONCONFORMITY, OPP_FOR_IMPROVEMENT, EXCEPTION, PROCESS_FOR_IMPROVEMENT (repeatable)",
        collectString,
        [] as string[],
      )
      .option(
        "--owner-id-matches-any <id>",
        "Filter to issues owned by any of the provided owner IDs (repeatable)",
        collectString,
        [] as string[],
      )
      .option(
        "--template-matches-any <template>",
        "Filter to issues matching any of the provided templates. Defaults to every template enabled for the organization. FEDRAMP_VULNERABILITY matches nothing unless FedRAMP vulnerability issues are enabled for the organization: STANDARD_ISSUE, STANDARD_POAM, FEDRAMP_VULNERABILITY (repeatable)",
        collectString,
        [] as string[],
      )
      .option(
        "--close-reason-matches-any <reason>",
        "Filter to issues closed for any of the provided reasons. Only applies to issues with a CLOSED status: RESOLVED, DUPLICATE, ACCEPTED, OTHER (repeatable)",
        collectString,
        [] as string[],
      )
      .option(
        "--closed-after-date <timestamp>",
        "Filter to issues closed on or after this date (ISO 8601 timestamp)",
      )
      .option(
        "--closed-before-date <timestamp>",
        "Filter to issues closed on or before this date (ISO 8601 timestamp)",
      )
      .option(
        "--include-issues-without-due-date <bool>",
        "Include undated issues with --due-before-date or --due-after-date (true/false)",
        (value) =>
          parseOptionalBoolString(value, "include-issues-without-due-date"),
      )
      .option(
        "--include-only-issues-without-due-date <bool>",
        "Include only undated issues (true/false); cannot combine with --due-before-date or --due-after-date",
        (value) =>
          parseOptionalBoolString(
            value,
            "include-only-issues-without-due-date",
          ),
      )
      .option(
        "--due-after-date <timestamp>",
        "Filter to issues with a due date on or after this date (ISO 8601 timestamp)",
      )
      .option(
        "--due-before-date <timestamp>",
        "Filter to issues with a due date on or before this date (ISO 8601 timestamp)",
      )
      .option(
        "--detected-after-date <timestamp>",
        "Filter to issues detected on or after this date (ISO 8601 timestamp)",
      )
      .option(
        "--detected-before-date <timestamp>",
        "Filter to issues detected on or before this date (ISO 8601 timestamp)",
      )
      .option(
        "--created-after-date <timestamp>",
        "Filter to issues created on or after this date (ISO 8601 timestamp)",
      )
      .option(
        "--created-before-date <timestamp>",
        "Filter to issues created on or before this date (ISO 8601 timestamp)",
      )
      .option(
        "--audit-id-matches-any <id>",
        "Filter to issues sourced from any of the provided audit IDs. Returns 400 when audits don't apply to the organization (repeatable)",
        collectString,
        [] as string[],
      )
      .option(
        "--control-id-matches-any <id>",
        "Filter to issues mapped to any of the provided control IDs (repeatable)",
        collectString,
        [] as string[],
      )
      .option(
        "--order-by <field>",
        "Field to sort the results by: dueDate, createdDate, detectedDate, lastModifiedDate, status, severity",
      )
      .option(
        "--order-direction <direction>",
        "Direction to sort the results in. One of `asc` or `desc`. Defaults to `asc`",
      ),
  ).action(
    async (opts: {
      pageSize?: number;
      pageCursor?: string;
      search?: string;
      readableIssueIdMatchesAny: string[];
      statusMatchesAny: NonNullable<
        NonNullable<ListData["query"]>["statusMatchesAny"]
      >;
      severityMatchesAny: NonNullable<
        NonNullable<ListData["query"]>["severityMatchesAny"]
      >;
      sourceMatchesAny: NonNullable<
        NonNullable<ListData["query"]>["sourceMatchesAny"]
      >;
      typeMatchesAny: NonNullable<
        NonNullable<ListData["query"]>["typeMatchesAny"]
      >;
      ownerIdMatchesAny: string[];
      templateMatchesAny: NonNullable<
        NonNullable<ListData["query"]>["templateMatchesAny"]
      >;
      closeReasonMatchesAny: NonNullable<
        NonNullable<ListData["query"]>["closeReasonMatchesAny"]
      >;
      closedAfterDate?: string;
      closedBeforeDate?: string;
      includeIssuesWithoutDueDate?: boolean;
      includeOnlyIssuesWithoutDueDate?: boolean;
      dueAfterDate?: string;
      dueBeforeDate?: string;
      detectedAfterDate?: string;
      detectedBeforeDate?: string;
      createdAfterDate?: string;
      createdBeforeDate?: string;
      auditIdMatchesAny: string[];
      controlIdMatchesAny: string[];
      orderBy?: NonNullable<ListData["query"]>["orderBy"];
      orderDirection?: NonNullable<ListData["query"]>["orderDirection"];
    }) => {
      await runSdk(getFlags, (api) =>
        list({
          client: api.client,
          query: {
            ...paginationQuery(opts),
            search: opts.search,
            readableIssueIdMatchesAny: opts.readableIssueIdMatchesAny,
            statusMatchesAny: opts.statusMatchesAny,
            severityMatchesAny: opts.severityMatchesAny,
            sourceMatchesAny: opts.sourceMatchesAny,
            typeMatchesAny: opts.typeMatchesAny,
            ownerIdMatchesAny: opts.ownerIdMatchesAny,
            templateMatchesAny: opts.templateMatchesAny,
            closeReasonMatchesAny: opts.closeReasonMatchesAny,
            closedAfterDate: opts.closedAfterDate,
            closedBeforeDate: opts.closedBeforeDate,
            includeIssuesWithoutDueDate: opts.includeIssuesWithoutDueDate,
            includeOnlyIssuesWithoutDueDate:
              opts.includeOnlyIssuesWithoutDueDate,
            dueAfterDate: opts.dueAfterDate,
            dueBeforeDate: opts.dueBeforeDate,
            detectedAfterDate: opts.detectedAfterDate,
            detectedBeforeDate: opts.detectedBeforeDate,
            createdAfterDate: opts.createdAfterDate,
            createdBeforeDate: opts.createdBeforeDate,
            auditIdMatchesAny: opts.auditIdMatchesAny,
            controlIdMatchesAny: opts.controlIdMatchesAny,
            orderBy: opts.orderBy,
            orderDirection: opts.orderDirection,
          },
        }),
      );
    },
  );

  issues
    .command("get")
    .description("Get an issue by ID")
    .requiredOption("--id <id>", "Issue ID")
    .action(async (opts: { id: string }) => {
      await runSdk(getFlags, (api) =>
        getIssue({ client: api.client, path: { issueId: opts.id } }),
      );
    });
}
