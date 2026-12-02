import type { Command } from "commander";
import { listSlaSettings } from "../generated/sdk.gen.js";
import {
  addPaginationOptions,
  paginationQuery,
  runSdk,
  type GetFlags,
} from "./helpers.js";

export function registerSlaSettingsCommand(
  program: Command,
  getFlags: GetFlags,
): void {
  const slaSettings = program
    .command("sla-settings")
    .description("Manage SLA settings");

  addPaginationOptions(
    slaSettings.command("list").description("List SLA settings"),
  ).action(async (opts) => {
    await runSdk(getFlags, (api) =>
      listSlaSettings({ client: api.client, query: paginationQuery(opts) }),
    );
  });
}
