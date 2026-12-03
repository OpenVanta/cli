import { Command, Option } from "commander";
import type { ExperimentalOperation } from "../codegen/experimental.js";
import { experimentalOperations } from "../generated/experimental.gen.js";
import { formDataBodySerializer } from "../generated/client/index.js";
import { printResponse } from "../output.js";
import {
  addJsonFileOptions,
  collectString,
  parseOptionalBoolString,
  readBinaryFile,
  readJSONPayload,
  withClient,
  writeDownloadedMedia,
  type GetFlags,
} from "./helpers.js";

const notice =
  "Experimental: these endpoints may change or be removed without prior notice. Commands may require a CLI update.";

function experimentalCommandError(
  command: string,
  error: unknown,
  response?: Response,
): unknown {
  // Missing responses indicate transport/request failures. Auth and rate-limit
  // failures also have their own remedies, rather than implying a changed API.
  if (!response || [401, 403, 429].includes(response.status)) return error;

  const details =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : JSON.stringify(error, null, 2);
  const outcome = [404, 405, 410].includes(response.status)
    ? "is unavailable"
    : "failed";
  return new Error(
    `Experimental command "vanta experimental ${command}" ${outcome} (HTTP ${response.status}).\n` +
      "The underlying experimental endpoint may have changed or been removed, so this command may no longer be available. Update the Vanta CLI and try again.\n" +
      `API error: ${details || response.statusText || "No error details returned"}`,
    { cause: error },
  );
}

export function registerExperimentalCommand(
  program: Command,
  getFlags: GetFlags,
  operations: ExperimentalOperation[] = experimentalOperations,
): void {
  const experimental = program
    .command("experimental")
    .description(
      "Use experimental APIs (may change or be removed without notice)",
    )
    .addHelpText("after", `\n${notice}`);
  if (!operations.length) {
    experimental.addHelpText(
      "after",
      "\nNo experimental endpoints are included in this CLI build.",
    );
    experimental.action(() => experimental.outputHelp());
  }
  for (const operation of operations) {
    const cmd = experimental
      .command(operation.command)
      .description(operation.description)
      .addHelpText("after", `\n${notice}`);
    for (const field of operation.inputs) {
      const option = new Option(
        `--${field.flag} <${field.placeholder}>`,
        field.description,
      ).makeOptionMandatory(field.required);
      if (field.array) {
        option.argParser((value: string, previous: string[] = []) =>
          collectString(value, previous),
        );
      }
      cmd.addOption(option);
    }
    if (operation.body?.type === "json") addJsonFileOptions(cmd);
    if (operation.download)
      cmd.option(
        "--output <path>",
        "Write downloaded file to this path (default: stdout)",
      );
    cmd.action(async () => {
      const opts = cmd.opts<Record<string, unknown>>();
      const path: Record<string, unknown> = {};
      const query: Record<string, unknown> = {};
      const headers: Record<string, string | null> = {};
      const fields: Record<string, unknown> = {};
      for (const field of operation.inputs) {
        const value =
          opts[
            cmd.options
              .find((o) => o.long === `--${field.flag}`)!
              .attributeName()
          ];
        if (value === undefined) continue;
        const convert = async (raw: string) => {
          if (field.kind === "file") return readBinaryFile(raw);
          if (field.kind === "boolean")
            return parseOptionalBoolString(raw, field.flag);
          if (field.kind === "page-size") {
            const size = Number(raw);
            if (!/^[+-]?\d+$/.test(raw) || !Number.isSafeInteger(size)) {
              throw new Error("invalid --page-size: expected an integer");
            }
            return size;
          }
          return raw;
        };
        const parsed = field.array
          ? await Promise.all((value as string[]).map(convert))
          : await convert(value as string);
        if (field.location === "path") path[field.name] = parsed;
        else if (field.location === "query") query[field.name] = parsed;
        else if (field.location === "header")
          headers[field.name] = Array.isArray(parsed)
            ? parsed.join(",")
            : String(parsed);
        else fields[field.name] = parsed;
      }
      let body: unknown;
      if (operation.body?.type === "json") {
        if (
          operation.body.required ||
          opts.json !== undefined ||
          opts.file !== undefined
        ) {
          body = await readJSONPayload(
            opts.json as string | undefined,
            opts.file as string | undefined,
          );
        }
        headers["Content-Type"] = "application/json";
      } else if (operation.body?.type === "multipart") {
        headers["Content-Type"] = null;
        if (operation.body.required || Object.keys(fields).length)
          body = fields;
      }
      process.stderr.write(`${notice}\n`);
      await withClient(getFlags, async (api, flags) => {
        const result = await api.client.request({
          url: operation.path,
          method: operation.method,
          security: [{ scheme: "bearer", type: "http" }],
          path,
          query,
          headers,
          body,
          ...(operation.body?.type === "multipart"
            ? formDataBodySerializer
            : {}),
          ...(operation.download ? { parseAs: "stream" as const } : {}),
        });
        if (result.error !== undefined)
          throw experimentalCommandError(
            operation.command,
            result.error,
            result.response,
          );
        if (operation.download)
          await writeDownloadedMedia(
            result.data,
            opts.output as string | undefined,
          );
        else printResponse(result.data, flags);
      });
    });
  }
}
