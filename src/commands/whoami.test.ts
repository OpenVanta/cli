import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { Command } from "commander";
import type { GlobalFlags } from "../api-client.js";
import { jsonResponse, stubFetch, useTempHome } from "../test-support.js";
import { registerWhoamiCommand } from "./whoami.js";

const userActor = {
  actorType: "USER",
  organization: { id: "org-1", displayName: "Example Organization" },
  role: { id: "role-1", name: "Admin" },
  user: {
    id: "user-1",
    email: "example-user@email.com",
    displayName: "Example User",
    isActive: true,
  },
  application: { id: "app-1", clientId: "vci_example", name: "Vanta CLI" },
  scopes: ["vanta-api.all:read", "vanta-api.all:write"],
};

const applicationActor = {
  ...userActor,
  actorType: "APPLICATION",
  role: null,
  user: null,
};

describe("vanta whoami", () => {
  let home: Awaited<ReturnType<typeof useTempHome>>;
  let net: ReturnType<typeof stubFetch>;
  let output: string;
  let flags: GlobalFlags;
  let me: () => Response;
  const savedEnv = new Map<string, string | undefined>();
  const envVars = [
    "VANTA_API_BASE",
    "VANTA_CLIENT_ID",
    "VANTA_CLIENT_SECRET",
    "VANTA_OAUTH_SCOPE",
  ];

  const run = async () => {
    const program = new Command().exitOverride();
    registerWhoamiCommand(program, () => flags);
    await program.parseAsync(["node", "vanta", "whoami"]);
  };
  const meRequests = () => net.requests.filter((r) => r.url.endsWith("/me"));

  beforeEach(async () => {
    for (const name of envVars) {
      savedEnv.set(name, process.env[name]);
      delete process.env[name];
    }
    home = await useTempHome();
    output = "";
    flags = {
      dryRun: false,
      verbose: false,
      pretty: false,
      agentMode: false,
      apiBase: "https://api.vanta.com/v1",
      clientId: "test-client",
      clientSecret: "test-secret",
    };
    me = () => jsonResponse(200, userActor);
    mock.method(process.stdout, "write", (chunk: string) => {
      output += chunk;
      return true;
    });
    net = stubFetch((req) =>
      req.url.endsWith("/oauth/token")
        ? jsonResponse(200, { access_token: "test-token", expires_in: 3600 })
        : me(),
    );
  });
  afterEach(async () => {
    net.restore();
    mock.restoreAll();
    await home.restore();
    for (const [name, value] of savedEnv) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  it("prints the current actor for a user token", async () => {
    await run();
    assert.deepEqual(JSON.parse(output), userActor);
    assert.equal(output, `${JSON.stringify(userActor)}\n`);
    const [request] = meRequests();
    assert.equal(request!.url, "https://api.vanta.com/v1/me");
    assert.equal(request!.method, "GET");
    assert.equal(request!.headers.get("authorization"), "Bearer test-token");
  });

  it("pretty-prints by default", async () => {
    flags.pretty = true;
    await run();
    assert.equal(output, `${JSON.stringify(userActor, null, 2)}\n`);
  });

  it("prints an application token's actor with no user or role", async () => {
    me = () => jsonResponse(200, applicationActor);
    await run();
    assert.deepEqual(JSON.parse(output), applicationActor);
  });

  it("explains rejected, under-scoped and unavailable responses", async () => {
    for (const [status, expected] of [
      [401, /Run `vanta login`/],
      [403, /vanta-api\.all:read.*vanta-api\.all:write/],
      [404, /not available for this organization yet/],
    ] as const) {
      const error = { message: `Server detail ${status}` };
      me = () => jsonResponse(status, error);
      await assert.rejects(run(), (err) => {
        assert(err instanceof Error);
        assert.match(err.message, expected);
        assert.match(err.message, new RegExp(`HTTP ${status}`));
        assert.match(err.message, new RegExp(`Server detail ${status}`));
        assert.deepEqual(err.cause, error);
        return true;
      });
    }
    assert.equal(output, "");
  });

  it("explains a rejection that has no body", async () => {
    me = () => new Response(null, { status: 401 });
    await assert.rejects(run(), /Run `vanta login`/);
  });

  it("leaves other API errors unchanged", async () => {
    for (const status of [429, 500]) {
      const error = { message: `Specific failure ${status}` };
      me = () => jsonResponse(status, error);
      await assert.rejects(run(), (err) => {
        assert.deepEqual(err, error);
        return true;
      });
    }
  });

  it("reports missing credentials without calling the API", async () => {
    flags.clientId = undefined;
    flags.clientSecret = undefined;
    await assert.rejects(run(), /missing auth credentials: run `vanta login`/);
    assert.equal(net.requests.length, 0);
  });

  it("dry runs never send requests", async () => {
    flags.dryRun = true;
    await run();
    assert.match(output, /DRY RUN GET https:\/\/api\.vanta\.com\/v1\/me/);
    assert.equal(net.requests.length, 0);
  });
});
