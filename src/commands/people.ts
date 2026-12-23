import type { Command } from "commander";
import {
  listPeople,
  getPerson,
  updatePerson,
  importReportingManagers,
  markAsNotPeople,
  markAsPeople,
  offboardPeople,
  clearLeaveForPerson,
  setLeaveForPerson,
} from "../generated/sdk.gen.js";
import type {
  ListPeopleData,
  UpdatePersonData,
  MarkAsNotPeopleData,
  MarkAsPeopleData,
  OffboardPeopleData,
  SetLeaveForPersonData,
} from "../generated/types.gen.js";
import { printResponse } from "../output.js";
import {
  addJsonFileOptions,
  addPaginationOptions,
  collectString,
  paginationQuery,
  readBinaryFile,
  readJSONPayload,
  runSdk,
  withClient,
  writeDownloadedMedia,
  type GetFlags,
} from "./helpers.js";

export function registerPeopleCommand(
  program: Command,
  getFlags: GetFlags,
): void {
  const people = program.command("people").description("Manage people");

  addPaginationOptions(
    people
      .command("list")
      .description("List people")
      .option(
        "--tasks-summary-status-matches-any <status>",
        "Filter individuals by those whose tasksSummary status is any of the provided values: COMPLETE, DUE_SOON, NONE, OFFBOARDING_COMPLETE, OFFBOARDING_DUE_SOON, OFFBOARDING_OVERDUE, OVERDUE, PAUSED (repeatable)",
        collectString,
        [] as string[],
      )
      .option(
        "--task-type-matches-any <type>",
        "Task types to filter by: COMPLETE_TRAININGS, ACCEPT_POLICIES, COMPLETE_CUSTOM_TASKS, COMPLETE_CUSTOM_OFFBOARDING_TASKS, INSTALL_DEVICE_MONITORING, COMPLETE_BACKGROUND_CHECKS (repeatable)",
        collectString,
        [] as string[],
      )
      .option(
        "--task-status-matches-any <status>",
        "Task statuses to filter by: COMPLETE, DUE_SOON, OVERDUE, NONE (repeatable)",
        collectString,
        [] as string[],
      )
      .option(
        "--email-and-name-filter <name>",
        "Filter people by email address, first name, or last name (partial match, case-insensitive)",
      )
      .option(
        "--group-ids-matches-any <id>",
        "Filter people matching any of the given group IDs (repeatable)",
        collectString,
        [] as string[],
      )
      .option(
        "--employment-status <status>",
        "Filter people matching the given employment status: UPCOMING, CURRENT, ON_LEAVE, INACTIVE, FORMER",
      )
      .option(
        "--framework-id-matches-any <id>",
        "Filter people in scope for any of the given framework IDs. Framework IDs are built-in framework identifiers or custom framework ObjectIds. Blank IDs match nothing (repeatable)",
        collectString,
        [] as string[],
      )
      .option(
        "--program-scope-id-matches-any <id>",
        "Filter people in scope for any of the given program scope IDs. Program scopes you cannot view are ignored. Blank IDs match nothing (repeatable)",
        collectString,
        [] as string[],
      )
      .option(
        "--business-unit-id-matches-any <id>",
        "Filter people in scope for any of the given business unit IDs. Blank IDs match nothing (repeatable)",
        collectString,
        [] as string[],
      ),
  ).action(
    async (opts: {
      pageSize?: number;
      pageCursor?: string;
      tasksSummaryStatusMatchesAny: NonNullable<
        NonNullable<ListPeopleData["query"]>["tasksSummaryStatusMatchesAny"]
      >;
      taskTypeMatchesAny: NonNullable<
        NonNullable<ListPeopleData["query"]>["taskTypeMatchesAny"]
      >;
      taskStatusMatchesAny: NonNullable<
        NonNullable<ListPeopleData["query"]>["taskStatusMatchesAny"]
      >;
      emailAndNameFilter?: string;
      groupIdsMatchesAny: string[];
      employmentStatus?: NonNullable<
        ListPeopleData["query"]
      >["employmentStatus"];
      frameworkIdMatchesAny: string[];
      programScopeIdMatchesAny: string[];
      businessUnitIdMatchesAny: string[];
    }) => {
      await runSdk(getFlags, (api) =>
        listPeople({
          client: api.client,
          query: {
            ...paginationQuery(opts),
            tasksSummaryStatusMatchesAny: opts.tasksSummaryStatusMatchesAny,
            taskTypeMatchesAny: opts.taskTypeMatchesAny,
            taskStatusMatchesAny: opts.taskStatusMatchesAny,
            emailAndNameFilter: opts.emailAndNameFilter,
            groupIdsMatchesAny: opts.groupIdsMatchesAny,
            employmentStatus: opts.employmentStatus,
            frameworkIdMatchesAny: opts.frameworkIdMatchesAny,
            programScopeIdMatchesAny: opts.programScopeIdMatchesAny,
            businessUnitIdMatchesAny: opts.businessUnitIdMatchesAny,
          },
        }),
      );
    },
  );

  people
    .command("get")
    .description("Get a person by ID")
    .requiredOption("--id <id>", "Person ID")
    .action(async (opts: { id: string }) => {
      await runSdk(getFlags, (api) =>
        getPerson({ client: api.client, path: { personId: opts.id } }),
      );
    });

  addJsonFileOptions(
    people
      .command("update")
      .description("Update a person")
      .requiredOption("--id <id>", "Person ID"),
  ).action(async (opts: { id: string; json?: string; file?: string }) => {
    const body = (await readJSONPayload(
      opts.json,
      opts.file,
    )) as UpdatePersonData["body"];
    await runSdk(getFlags, (api) =>
      updatePerson({ client: api.client, path: { personId: opts.id }, body }),
    );
  });

  people
    .command("import-reporting-managers")
    .description("Import reporting managers")
    .requiredOption(
      "--file <path>",
      "CSV with employeeEmail,managerEmail columns; use null as managerEmail to clear an assignment (max 5 MiB, 10,000 rows)",
    )
    .option(
      "--output <path>",
      "Request a CSV report and write it to this path (default: print JSON summary)",
    )
    .action(async (opts: { file: string; output?: string }) => {
      const file = await readBinaryFile(opts.file);
      await withClient(getFlags, async (api, flags) => {
        const result = await importReportingManagers({
          client: api.client,
          parseAs: opts.output ? "blob" : "auto",
          headers: opts.output ? { Accept: "text/csv" } : undefined,
          body: { file },
        });
        if (result.error) throw result.error;
        if (opts.output) {
          const dest = opts.output.trim();
          await writeDownloadedMedia(result.data, dest);
          if (dest) printResponse({ savedTo: dest }, flags);
        } else {
          printResponse(result.data, flags);
        }
      });
    });

  addJsonFileOptions(
    people
      .command("mark-as-not-people")
      .description("Mark accounts as not people"),
  ).action(async (opts: { json?: string; file?: string }) => {
    const body = (await readJSONPayload(
      opts.json,
      opts.file,
    )) as MarkAsNotPeopleData["body"];
    await runSdk(getFlags, (api) =>
      markAsNotPeople({ client: api.client, body }),
    );
  });

  addJsonFileOptions(
    people.command("mark-as-people").description("Mark accounts as people"),
  ).action(async (opts: { json?: string; file?: string }) => {
    const body = (await readJSONPayload(
      opts.json,
      opts.file,
    )) as MarkAsPeopleData["body"];
    await runSdk(getFlags, (api) => markAsPeople({ client: api.client, body }));
  });

  addJsonFileOptions(
    people.command("offboard").description("Offboard people"),
  ).action(async (opts: { json?: string; file?: string }) => {
    const body = (await readJSONPayload(
      opts.json,
      opts.file,
    )) as OffboardPeopleData["body"];
    await runSdk(getFlags, (api) =>
      offboardPeople({ client: api.client, body }),
    );
  });

  people
    .command("clear-leave")
    .description("Clear leave for a person")
    .requiredOption("--id <id>", "Person ID")
    .action(async (opts: { id: string }) => {
      await runSdk(getFlags, (api) =>
        clearLeaveForPerson({
          client: api.client,
          path: { personId: opts.id },
        }),
      );
    });

  addJsonFileOptions(
    people
      .command("set-leave")
      .description("Set leave for a person")
      .requiredOption("--id <id>", "Person ID"),
  ).action(async (opts: { id: string; json?: string; file?: string }) => {
    const body = (await readJSONPayload(
      opts.json,
      opts.file,
    )) as SetLeaveForPersonData["body"];
    await runSdk(getFlags, (api) =>
      setLeaveForPerson({
        client: api.client,
        path: { personId: opts.id },
        body,
      }),
    );
  });
}
