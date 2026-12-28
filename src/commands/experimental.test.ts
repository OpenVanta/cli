import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { jsonResponse, stubFetch, useTempHome } from "../test-support.js";
import { experimentalRequest, runSdk } from "./helpers.js";

describe("experimental endpoint errors", () => {
  let home: Awaited<ReturnType<typeof useTempHome>>;
  let net: ReturnType<typeof stubFetch>;
  let output: string;
  let warning: string;
  let dryRun: boolean;

  const run = () =>
    runSdk(
      () => ({
        dryRun,
        verbose: false,
        pretty: false,
        agentMode: false,
        apiBase: "https://api.vanta.com/v1",
        clientId: "test-client",
        clientSecret: "test-secret",
      }),
      (api) =>
        experimentalRequest("try-something-new", () =>
          api.client.request({
            method: "GET",
            url: "/experimental/odd:route",
            security: [{ type: "http", scheme: "bearer" }],
          }),
        ),
    );

  beforeEach(async () => {
    home = await useTempHome();
    output = "";
    warning = "";
    dryRun = false;
    mock.method(process.stdout, "write", (chunk: string) => {
      output += chunk;
      return true;
    });
    mock.method(process.stderr, "write", (chunk: string) => {
      warning += chunk;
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

  function endpoint(response: () => Response): void {
    net.restore();
    net = stubFetch((req) =>
      req.url.endsWith("/oauth/token")
        ? jsonResponse(200, { access_token: "test-token", expires_in: 3600 })
        : response(),
    );
  }

  it("warns on stderr and preserves successful output and authorization", async () => {
    await run();
    assert.deepEqual(JSON.parse(output), { ok: true });
    assert.match(warning, /may change or be removed/);
    assert.equal(
      net.requests.at(-1)!.headers.get("authorization"),
      "Bearer test-token",
    );
  });

  it("explains endpoint failures and retains full API details", async () => {
    for (const status of [400, 404, 405, 410, 422, 500, 503]) {
      const error = {
        message: "Request no longer supported",
        fields: { newField: "Required" },
      };
      endpoint(() => jsonResponse(status, error));
      await assert.rejects(run(), (err) => {
        assert(err instanceof Error);
        assert.match(
          err.message,
          new RegExp(`vanta experimental try-something-new.*HTTP ${status}`),
        );
        if ([404, 405, 410].includes(status))
          assert.match(err.message, /is unavailable/);
        assert.match(err.message, /endpoint may have changed or been removed/);
        assert.match(err.message, /Update the Vanta CLI/);
        assert.match(err.message, /newField/);
        assert.deepEqual(err.cause, error);
        return true;
      });
    }
    assert.equal(output, "");
  });

  it("handles text, empty errors and changed JSON responses", async () => {
    for (const [status, body, contentType, detail] of [
      [404, "Route was removed", "text/plain", /Route was removed/],
      [410, "", "text/plain", /HTTP 410/],
      [200, "{broken json", "application/json", /API error:/],
    ] as const) {
      endpoint(
        () =>
          new Response(body, {
            status,
            headers: { "content-type": contentType },
          }),
      );
      await assert.rejects(run(), (err) => {
        assert(err instanceof Error);
        assert.match(err.message, /endpoint may have changed or been removed/);
        assert.match(err.message, detail);
        return true;
      });
    }
  });

  it("preserves authentication and rate-limit diagnostics", async () => {
    for (const status of [401, 403, 429]) {
      const error = { message: `Specific failure ${status}` };
      endpoint(() => jsonResponse(status, error));
      await assert.rejects(run(), (err) => {
        assert.deepEqual(err, error);
        return true;
      });
    }
  });

  it("reports missing records without claiming the endpoint is unavailable", async () => {
    const error = {
      message: "DataSubjectRequest with id missing-id not found",
    };
    endpoint(() => jsonResponse(404, error));
    await assert.rejects(run(), (err) => {
      assert.deepEqual(err, error);
      return true;
    });
  });

  it("preserves transport and local failures", async () => {
    const offline = new TypeError("Connection failed");
    endpoint(() => {
      throw offline;
    });
    await assert.rejects(run(), (err) => err === offline);
    const local = new Error("Local input error");
    await assert.rejects(
      experimentalRequest("test", async () => {
        throw local;
      }),
      (err) => err === local,
    );
  });

  it("dry runs never send requests", async () => {
    dryRun = true;
    await run();
    assert.match(
      output,
      /DRY RUN GET https:\/\/api.vanta.com\/v1\/experimental\/odd:route/,
    );
    assert.equal(net.requests.length, 0);
  });
});
