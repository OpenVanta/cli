import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { Command } from "commander";
import { generateExperimentalOperations } from "../codegen/experimental.js";
import { jsonResponse, stubFetch, useTempHome } from "../test-support.js";
import { registerExperimentalCommand } from "./experimental.js";

const operations = generateExperimentalOperations(
  JSON.parse(
    readFileSync(
      new URL("../codegen/fixtures/experimental.json", import.meta.url),
      "utf8",
    ),
  ),
);

describe("experimental commands", () => {
  let home: Awaited<ReturnType<typeof useTempHome>>;
  let net: ReturnType<typeof stubFetch>;
  let dryRun: boolean;
  let output: string;
  let warnings: string;

  function program() {
    const cmd = new Command().exitOverride().configureOutput({
      writeOut: (text) => {
        output += text;
      },
      writeErr: (text) => {
        warnings += text;
      },
    });
    registerExperimentalCommand(
      cmd,
      () => ({
        dryRun,
        verbose: false,
        pretty: false,
        agentMode: false,
        apiBase: "https://api.vanta.com/v1",
        clientId: "test-client",
        clientSecret: "test-secret",
      }),
      operations,
    );
    return cmd;
  }

  beforeEach(async () => {
    home = await useTempHome();
    dryRun = false;
    output = "";
    warnings = "";
    mock.method(process.stdout, "write", (chunk: string) => {
      output += chunk;
      return true;
    });
    mock.method(process.stderr, "write", (chunk: string) => {
      warnings += chunk;
      return true;
    });
    net = stubFetch((req) =>
      req.url.endsWith("/oauth/token")
        ? jsonResponse(200, { access_token: "test-token", expires_in: 3600 })
        : jsonResponse(200, { ok: true }),
    );
  });

  afterEach(async () => {
    net.restore();
    mock.restoreAll();
    await home.restore();
  });

  it("discovers flags, choices, repeatability and the experimental warning in help", () => {
    const cmd = program().commands[0].commands.find(
      (cmd) => cmd.name() === "try-something-new",
    )!;
    const help = cmd.helpInformation();
    assert.match(help, /--subject-id <id>/);
    assert.match(help, /FAST, THOROUGH/);
    assert.match(help, /repeatable/);
    assert.match(help, /--after <timestamp>/);
    assert.match(help, /--json <json>/);
    assert.match(help, /--file <path>/);
    assert(
      !program().commands.some((cmd) => cmd.name() === "try-something-new"),
    );
  });

  it("preserves arbitrary paths and values, sends bearer auth, and warns on stderr", async () => {
    await program().parseAsync(
      [
        "experimental",
        "try-something-new",
        "--subject-id",
        "s/a b",
        "--mode",
        "FUTURE",
        "--tag",
        "one",
        "--tag",
        "two",
        "--enabled",
        "false",
        "--page-size",
        "-4",
        "--x-request-id",
        "req-1",
        "--json",
        '{"count":"001"}',
      ],
      { from: "user" },
    );
    const req = net.requests.at(-1)!;
    const url = new URL(req.url);
    assert.equal(
      url.pathname,
      "/v1/experimental/odd:route/s%2Fa%20b/doSomething",
    );
    assert.equal(url.searchParams.get("mode"), "FUTURE");
    assert.deepEqual(url.searchParams.getAll("tag"), ["one", "two"]);
    assert.equal(url.searchParams.get("enabled"), "false");
    assert.equal(url.searchParams.get("pageSize"), "-4");
    assert.equal(req.headers.get("authorization"), "Bearer test-token");
    assert.equal(req.headers.get("x-request-id"), "req-1");
    assert.equal(req.method, "POST");
    assert.equal(req.body, '{"count":"001"}');
    assert.deepEqual(JSON.parse(output), { ok: true });
    assert.match(warnings, /may change or be removed/);
  });

  it("reads JSON files and rejects missing or conflicting payloads before sending", async () => {
    const file = join(home.dir, "body.json");
    await writeFile(file, '{"name":"example"}');
    await program().parseAsync(
      [
        "experimental",
        "try-something-new",
        "--subject-id",
        "s",
        "--file",
        file,
      ],
      { from: "user" },
    );
    assert.equal(net.requests.at(-1)!.body, '{"name":"example"}');
    const count = net.requests.length;
    await assert.rejects(
      program().parseAsync(
        ["experimental", "try-something-new", "--subject-id", "s"],
        { from: "user" },
      ),
      /missing payload/,
    );
    await assert.rejects(
      program().parseAsync(
        [
          "experimental",
          "try-something-new",
          "--subject-id",
          "s",
          "--json",
          "{}",
          "--file",
          file,
        ],
        { from: "user" },
      ),
      /either --json or --file/,
    );
    await assert.rejects(
      program().parseAsync(
        ["experimental", "try-something-new", "--json", "{}"],
        { from: "user" },
      ),
      /required option/,
    );
    assert.equal(net.requests.length, count);
  });

  it("uploads multipart file bytes with repeated fields and the correct content type", async () => {
    const file = join(home.dir, "evidence.txt");
    await writeFile(file, "sample evidence");
    await program().parseAsync(
      [
        "experimental",
        "attach-evidence",
        "--evidence",
        file,
        "--labels",
        "a",
        "--labels",
        "b",
        "--approved",
        "false",
      ],
      { from: "user" },
    );
    const req = net.requests.at(-1)!;
    assert.match(
      req.headers.get("content-type")!,
      /^multipart\/form-data; boundary=/,
    );
    assert.match(req.body, /filename="evidence.txt"/);
    assert.match(req.body, /sample evidence/);
    assert.equal(req.body.match(/name="labels"/g)?.length, 2);
    assert.match(req.body, /name="approved"\r\n\r\nfalse/);
  });

  it("downloads bytes to --output and preserves removed endpoint errors", async () => {
    net.restore();
    net = stubFetch((req) =>
      req.url.endsWith("/oauth/token")
        ? jsonResponse(200, { access_token: "test-token", expires_in: 3600 })
        : new Response(new Uint8Array([0, 255, 1]), {
            headers: { "content-type": "application/octet-stream" },
          }),
    );
    const file = join(home.dir, "report.bin");
    await program().parseAsync(
      ["experimental", "fetch-report", "--output", file],
      { from: "user" },
    );
    assert.deepEqual([...(await readFile(file))], [0, 255, 1]);
    net.restore();
    const error = {
      message: "Experimental endpoint not found. It may have been removed.",
    };
    net = stubFetch((req) =>
      req.url.endsWith("/oauth/token")
        ? jsonResponse(200, { access_token: "test-token", expires_in: 3600 })
        : jsonResponse(404, error),
    );
    await assert.rejects(
      program().parseAsync(["experimental", "fetch-report", "--output", file], {
        from: "user",
      }),
      (err) => {
        assert(err instanceof Error);
        assert.match(err.message, /fetch-report.*is unavailable.*HTTP 404/);
        assert.match(err.message, /endpoint may have changed or been removed/);
        assert.match(err.message, /Update the Vanta CLI/);
        assert.match(err.message, /Experimental endpoint not found/);
        assert.deepEqual(err.cause, error);
        return true;
      },
    );
    assert.deepEqual([...(await readFile(file))], [0, 255, 1]);
  });

  it("explains incompatible endpoint failures while retaining the full API error", async () => {
    for (const status of [400, 404, 405, 410, 422, 500, 503]) {
      net.restore();
      const error = {
        message: "Request no longer supported",
        fields: { newField: "Required" },
      };
      net = stubFetch((req) =>
        req.url.endsWith("/oauth/token")
          ? jsonResponse(200, { access_token: "test-token", expires_in: 3600 })
          : jsonResponse(status, error),
      );
      await assert.rejects(
        program().parseAsync(["experimental", "ping"], { from: "user" }),
        (err) => {
          assert(err instanceof Error);
          assert.match(
            err.message,
            new RegExp(`vanta experimental ping.*HTTP ${status}`),
          );
          assert.match(err.message, /command may no longer be available/);
          assert.match(err.message, /Update the Vanta CLI/);
          assert.match(err.message, /newField/);
          assert.deepEqual(err.cause, error);
          return true;
        },
      );
    }
    assert.equal(output, "", "failures must not emit response data to stdout");
  });

  it("handles plain text, empty errors, and changed JSON responses", async () => {
    for (const [status, body, contentType, detail] of [
      [404, "Route was removed", "text/plain", /Route was removed/],
      [410, "", "text/plain", /HTTP 410/],
      [200, "{broken json", "application/json", /API error:/],
    ] as const) {
      net.restore();
      net = stubFetch((req) =>
        req.url.endsWith("/oauth/token")
          ? jsonResponse(200, { access_token: "test-token", expires_in: 3600 })
          : new Response(body, {
              status,
              headers: { "content-type": contentType },
            }),
      );
      await assert.rejects(
        program().parseAsync(["experimental", "ping"], { from: "user" }),
        (err) => {
          assert(err instanceof Error);
          assert.match(
            err.message,
            /endpoint may have changed or been removed/,
          );
          assert.match(err.message, detail);
          return true;
        },
      );
    }
  });

  it("preserves authentication and rate-limit errors without suggesting a changed endpoint", async () => {
    for (const status of [401, 403, 429]) {
      net.restore();
      const error = { message: `Specific failure ${status}` };
      net = stubFetch((req) =>
        req.url.endsWith("/oauth/token")
          ? jsonResponse(200, { access_token: "test-token", expires_in: 3600 })
          : jsonResponse(status, error),
      );
      await assert.rejects(
        program().parseAsync(["experimental", "ping"], { from: "user" }),
        (err) => {
          assert.deepEqual(err, error);
          return true;
        },
      );
    }
  });

  it("preserves transport and local output failures", async () => {
    net.restore();
    const offline = new TypeError("Connection failed");
    net = stubFetch((req) => {
      if (req.url.endsWith("/oauth/token"))
        return jsonResponse(200, {
          access_token: "test-token",
          expires_in: 3600,
        });
      throw offline;
    });
    await assert.rejects(
      program().parseAsync(["experimental", "ping"], { from: "user" }),
      (err) => err === offline,
    );
    net.restore();
    net = stubFetch((req) =>
      req.url.endsWith("/oauth/token")
        ? jsonResponse(200, { access_token: "test-token", expires_in: 3600 })
        : new Response("report", {
            headers: { "content-type": "application/octet-stream" },
          }),
    );
    await assert.rejects(
      program().parseAsync(
        [
          "experimental",
          "fetch-report",
          "--output",
          join(home.dir, "missing", "report.bin"),
        ],
        { from: "user" },
      ),
      /ENOENT/,
    );
  });

  it("dry runs never load credentials or send requests", async () => {
    dryRun = true;
    await program().parseAsync(
      [
        "experimental",
        "try-something-new",
        "--subject-id",
        "s",
        "--json",
        "{}",
      ],
      { from: "user" },
    );
    assert.match(
      output,
      /DRY RUN POST https:\/\/api.vanta.com\/v1\/experimental\/odd:route\/s\/doSomething/,
    );
    assert.equal(net.requests.length, 0);
  });
});
