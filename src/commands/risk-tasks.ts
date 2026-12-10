import type { Command } from "commander";
import {
  listRiskTasks,
  getRiskTask,
  updateRiskTask,
  completeRiskTask,
  reopenRiskTask,
} from "../generated/sdk.gen.js";
import type {
  UpdateRiskTaskData,
  CompleteRiskTaskData,
} from "../generated/types.gen.js";
import {
  addJsonFileOptions,
  addPaginationOptions,
  collectString,
  paginationQuery,
  readJSONPayload,
  runSdk,
  type GetFlags,
} from "./helpers.js";

export function registerRiskTasksCommand(
  program: Command,
  getFlags: GetFlags,
): void {
  const riskTasks = program
    .command("risk-tasks")
    .description("Manage risk tasks");

  addPaginationOptions(
    riskTasks
      .command("list")
      .description("List risk tasks")
      .option(
        "--risk-scenario-id-matches-any <id>",
        "Only return tasks linked to at least one of these risk scenarios. Give each risk scenario's `riskId`, as `riskScenarioIds` lists it, or its object ID. When several risk scenarios share a `riskId`, it names the one that isn't archived, or else the one archived first. A value that names no risk scenario you can view matches no task (repeatable)",
        collectString,
        [] as string[],
      ),
  ).action(
    async (opts: {
      pageSize?: number;
      pageCursor?: string;
      riskScenarioIdMatchesAny: string[];
    }) => {
      await runSdk(getFlags, (api) =>
        listRiskTasks({
          client: api.client,
          query: {
            ...paginationQuery(opts),
            riskScenarioIdMatchesAny: opts.riskScenarioIdMatchesAny,
          },
        }),
      );
    },
  );

  riskTasks
    .command("get")
    .description("Get a risk task by ID")
    .requiredOption("--id <id>", "Risk task ID")
    .action(async (opts: { id: string }) => {
      await runSdk(getFlags, (api) =>
        getRiskTask({ client: api.client, path: { riskTaskId: opts.id } }),
      );
    });

  addJsonFileOptions(
    riskTasks
      .command("update")
      .description("Update a risk task")
      .requiredOption("--id <id>", "Risk task ID"),
  ).action(async (opts: { id: string; json?: string; file?: string }) => {
    const body = (await readJSONPayload(
      opts.json,
      opts.file,
    )) as UpdateRiskTaskData["body"];
    await runSdk(getFlags, (api) =>
      updateRiskTask({
        client: api.client,
        path: { riskTaskId: opts.id },
        body,
      }),
    );
  });

  addJsonFileOptions(
    riskTasks
      .command("complete")
      .description("Complete a risk task")
      .requiredOption("--id <id>", "Risk task ID"),
  ).action(async (opts: { id: string; json?: string; file?: string }) => {
    const body = (
      opts.json !== undefined || opts.file !== undefined
        ? await readJSONPayload(opts.json, opts.file)
        : undefined
    ) as CompleteRiskTaskData["body"];
    await runSdk(getFlags, (api) =>
      completeRiskTask({
        client: api.client,
        path: { riskTaskId: opts.id },
        body,
      }),
    );
  });

  riskTasks
    .command("reopen")
    .description("Reopen a risk task")
    .requiredOption("--id <id>", "Risk task ID")
    .action(async (opts: { id: string }) => {
      await runSdk(getFlags, (api) =>
        reopenRiskTask({ client: api.client, path: { riskTaskId: opts.id } }),
      );
    });
}
