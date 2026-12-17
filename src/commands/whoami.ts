import type { Command } from "commander";
import { printResponse } from "../output.js";
import { withClient, type GetFlags } from "./helpers.js";

type CurrentActor = {
  actorType: string;
  organization: { id: string; displayName: string };
  role: { id: string; name: string } | null;
  user: {
    id: string;
    email: string;
    displayName: string;
    isActive: boolean;
  } | null;
  application: { id: string; clientId: string; name: string };
  scopes: string[];
};

const guidance: Record<number, string> = {
  401: "Not signed in, or the saved login was rejected or has expired. Run `vanta login` to sign in again.",
  403: "The current login's token is missing the required scope: `vanta-api.all:read` or `vanta-api.all:write`. Sign in again with one of them (`vanta login`, or pass `--scope`).",
  404: "`vanta whoami` is not available for this organization yet; the endpoint is still being rolled out. If this persists, updating the Vanta CLI may help.",
};

function apiErrorMessage(error: unknown): string {
  if (typeof error === "string") return error.trim();
  if (error && typeof error === "object" && "message" in error) {
    const { message } = error as { message: unknown };
    if (typeof message === "string") return message.trim();
  }
  return "";
}

export function registerWhoamiCommand(
  program: Command,
  getFlags: GetFlags,
): void {
  program
    .command("whoami")
    .description(
      "Show the organization, user, role, application and scopes the current login authenticates as",
    )
    .action(async () => {
      await withClient(getFlags, async (api, flags) => {
        const { data, error, response } = await api.client.get<
          { 200: CurrentActor },
          unknown
        >({
          url: "/me",
          security: [{ type: "http", scheme: "bearer" }],
        });
        if (error !== undefined || !response?.ok) {
          const help = response && guidance[response.status];
          if (!help) throw error ?? new Error("No response from the API");
          const detail = apiErrorMessage(error);
          throw new Error(
            detail
              ? `${help}\nAPI error (HTTP ${response.status}): ${detail}`
              : help,
            { cause: error },
          );
        }
        printResponse(data, flags);
      });
    });
}
