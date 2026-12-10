import type { Command } from "commander";
import { listCustomAgents } from "../generated/sdk.gen.js";
import { experimentalRequest, runSdk, type GetFlags } from "./helpers.js";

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
}
