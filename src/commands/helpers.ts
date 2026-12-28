import { readFile, writeFile } from "node:fs/promises";
import { basename, extname } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { Command } from "commander";
import {
  newAPIClient,
  type ApiClient,
  type GlobalFlags,
} from "../api-client.js";
import { printResponse } from "../output.js";

export type GetFlags = () => GlobalFlags;

export function collectString(value: string, previous: string[]): string[] {
  return [...previous, value];
}

export function addPaginationOptions(cmd: Command): Command {
  return cmd
    .option("--page-size <n>", "Number of results to return", (v) => {
      const size = Number(v);
      if (!/^[+-]?\d+$/.test(v) || !Number.isSafeInteger(size)) {
        throw new Error("invalid --page-size: expected an integer");
      }
      return size;
    })
    .option("--page-cursor <cursor>", "Pagination cursor");
}

export function addJsonFileOptions(cmd: Command): Command {
  return cmd
    .option("--json <json>", "Inline JSON payload")
    .option("--file <path>", "Path to a JSON payload file");
}

export function paginationQuery(opts: {
  pageSize?: number;
  pageCursor?: string;
}): { pageSize?: number; pageCursor?: string } {
  return {
    ...(opts.pageSize !== undefined ? { pageSize: opts.pageSize } : {}),
    ...(opts.pageCursor?.trim() ? { pageCursor: opts.pageCursor.trim() } : {}),
  };
}

export async function readJSONPayload(
  jsonRaw?: string,
  filePath?: string,
): Promise<unknown> {
  const hasInline = Boolean(jsonRaw?.trim());
  const hasFile = Boolean(filePath?.trim());
  if (hasInline && hasFile) {
    throw new Error("pass either --json or --file, not both");
  }
  if (!hasInline && !hasFile) {
    throw new Error("missing payload: pass --json or --file");
  }

  const raw = hasInline
    ? jsonRaw!.trim()
    : await readFile(filePath!.trim(), "utf8");

  try {
    return JSON.parse(raw) as unknown;
  } catch (err) {
    throw new Error(`invalid json payload: ${(err as Error).message}`);
  }
}

export function parseOptionalBoolString(
  value: string | undefined,
  flagName: string,
): boolean | undefined {
  if (value === undefined || value.trim() === "") return undefined;
  switch (value.trim().toLowerCase()) {
    case "true":
    case "1":
    case "yes":
      return true;
    case "false":
    case "0":
    case "no":
      return false;
    default:
      throw new Error(`invalid --${flagName}: expected true or false`);
  }
}

export async function withClient<T>(
  getFlags: GetFlags,
  fn: (api: ApiClient, flags: GlobalFlags) => Promise<T>,
): Promise<T | undefined> {
  const flags = getFlags();
  const api = await newAPIClient(flags);
  try {
    return await fn(api, flags);
  } catch (err) {
    const handled = api.handleError(err);
    if (handled !== undefined) throw handled;
    return undefined;
  }
}

export async function runSdk<T>(
  getFlags: GetFlags,
  call: (api: ApiClient) => Promise<{ data?: T; error?: unknown }>,
): Promise<void> {
  await withClient(getFlags, async (api, flags) => {
    const { data, error } = await call(api);
    if (error) throw error;
    printResponse(data, flags);
  });
}

// Upload formats the API accepts; anything else is sent as application/octet-stream.
const UPLOAD_CONTENT_TYPES: Record<string, string> = {
  ".ai": "application/postscript",
  ".csv": "text/csv",
  ".doc": "application/msword",
  ".docx":
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".json": "application/json",
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".txt": "text/plain",
  ".webp": "image/webp",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".zip": "application/zip",
};

export async function readBinaryFile(path: string): Promise<Blob> {
  const buf = await readFile(path);
  // Unnamed binary files can be sent with filename="", which the API reads as a
  // text field. Type it too so the API accepts formats it can't sniff (e.g. .txt).
  const type = UPLOAD_CONTENT_TYPES[extname(path).toLowerCase()] ?? "";
  return new File([buf], basename(path), { type });
}

export async function writeDownloadedMedia(
  data: unknown,
  outputPath: string | undefined,
): Promise<void> {
  const dest = outputPath?.trim();

  const writeBytes = async (buf: Buffer) => {
    if (dest) {
      await writeFile(dest, buf);
      return;
    }
    process.stdout.write(buf);
  };

  if (typeof Blob !== "undefined" && data instanceof Blob) {
    await writeBytes(Buffer.from(await data.arrayBuffer()));
    return;
  }

  if (
    data &&
    typeof data === "object" &&
    "arrayBuffer" in data &&
    typeof (data as { arrayBuffer: unknown }).arrayBuffer === "function"
  ) {
    const ab = await (
      data as { arrayBuffer: () => Promise<ArrayBuffer> }
    ).arrayBuffer();
    await writeBytes(Buffer.from(ab));
    return;
  }

  if (data instanceof ArrayBuffer) {
    await writeBytes(Buffer.from(data));
    return;
  }

  if (Buffer.isBuffer(data) || data instanceof Uint8Array) {
    await writeBytes(Buffer.from(data));
    return;
  }

  if (
    data instanceof ReadableStream ||
    (data &&
      typeof data === "object" &&
      "getReader" in data &&
      typeof (data as { getReader: unknown }).getReader === "function")
  ) {
    const stream = data as ReadableStream<Uint8Array>;
    if (dest) {
      const { createWriteStream } = await import("node:fs");
      await pipeline(
        Readable.fromWeb(stream as import("node:stream/web").ReadableStream),
        createWriteStream(dest),
      );
      return;
    }
    const reader = stream.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) process.stdout.write(value);
    }
    return;
  }

  if (
    data &&
    typeof data === "object" &&
    "pipe" in data &&
    typeof (data as { pipe: unknown }).pipe === "function"
  ) {
    const nodeStream = data as NodeJS.ReadableStream;
    if (dest) {
      const { createWriteStream } = await import("node:fs");
      await pipeline(nodeStream, createWriteStream(dest));
      return;
    }
    await new Promise<void>((resolve, reject) => {
      nodeStream.on("error", reject);
      nodeStream.on("end", () => resolve());
      nodeStream.on("close", () => resolve());
      nodeStream.pipe(process.stdout, { end: false });
    });
    return;
  }

  throw new Error(
    `unsupported media response type: ${Object.prototype.toString.call(data)}`,
  );
}

// Wrap only endpoint failures: local input, transport, auth and rate-limit
// errors retain their original diagnostics.
export async function experimentalRequest<
  T extends { error?: unknown; response?: Response },
>(command: string, call: () => Promise<T>): Promise<T> {
  process.stderr.write(
    "Experimental: these endpoints may change or be removed without prior notice. Commands may require a CLI update.\n",
  );
  const result = await call();
  if (
    result.error &&
    result.response &&
    ![401, 403, 429].includes(result.response.status)
  ) {
    const error = result.error;
    const details =
      error instanceof Error
        ? error.message
        : typeof error === "string"
          ? error
          : JSON.stringify(error, null, 2);
    // A missing record is a valid response from an available endpoint.
    if (
      result.response.status === 404 &&
      /\bwith id\b[\s\S]*\bnot found\b/i.test(details)
    ) {
      return result;
    }
    const outcome = [404, 405, 410].includes(result.response.status)
      ? "is unavailable"
      : "failed";
    throw new Error(
      `Experimental command "vanta experimental ${command}" ${outcome} (HTTP ${result.response.status}).\n` +
        "The underlying experimental endpoint may have changed or been removed, so this command may no longer be available. Update the Vanta CLI and try again.\n" +
        `API error: ${details || result.response.statusText || "No error details returned"}`,
      { cause: error },
    );
  }
  return result;
}
