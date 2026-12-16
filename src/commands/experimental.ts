import type { Command } from "commander";
import { listCustomAgents, createCustomAgent } from "../generated/sdk.gen.js";
import type { CreateCustomAgentData } from "../generated/types.gen.js";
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
}
