import type { Command } from "commander";
import {
  getOrganization,
  getCompanyProfile,
  updateCompanyProfile,
} from "../generated/sdk.gen.js";
import type { UpdateCompanyProfileData } from "../generated/types.gen.js";
import {
  addJsonFileOptions,
  readJSONPayload,
  runSdk,
  type GetFlags,
} from "./helpers.js";

export function registerOrganizationCommand(
  program: Command,
  getFlags: GetFlags,
): void {
  const organization = program
    .command("organization")
    .description("Manage organization");

  organization
    .command("get")
    .description("Get the connected organization")
    .action(async () => {
      await runSdk(getFlags, (api) => getOrganization({ client: api.client }));
    });

  organization
    .command("get-company-profile")
    .description("Get the connected organization's company profile")
    .action(async () => {
      await runSdk(getFlags, (api) =>
        getCompanyProfile({ client: api.client }),
      );
    });

  addJsonFileOptions(
    organization
      .command("update-company-profile")
      .description("Update the company profile"),
  ).action(async (opts: { json?: string; file?: string }) => {
    const body = (await readJSONPayload(
      opts.json,
      opts.file,
    )) as UpdateCompanyProfileData["body"];
    await runSdk(getFlags, (api) =>
      updateCompanyProfile({ client: api.client, body }),
    );
  });
}
