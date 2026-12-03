import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { generateExperimentalOperations } from "./experimental.js";

const fixture = () =>
  JSON.parse(
    readFileSync(
      new URL("./fixtures/experimental.json", import.meta.url),
      "utf8",
    ),
  );

describe("experimental codegen", () => {
  it("uses operation IDs regardless of path conventions and keeps stable operations out", () => {
    const ops = generateExperimentalOperations(fixture());
    assert.deepEqual(
      ops.map((op) => op.command),
      ["attach-evidence", "fetch-report", "ping", "try-something-new"],
    );
    const op = ops.find((op) => op.command === "try-something-new")!;
    assert.equal(op.path, "/experimental/odd:route/{subjectId}/doSomething");
    assert.equal(op.method, "POST");
    assert.equal(op.description, "Try a new operation");
    assert.deepEqual(op.body, { type: "json", required: true });
    assert.equal(op.inputs.filter((p) => p.name === "mode").length, 1);
    assert.match(
      op.inputs.find((p) => p.name === "mode")!.description,
      /Processing mode.*FAST, THOROUGH/,
    );
    assert.equal(op.inputs.find((p) => p.name === "subjectId")!.required, true);
    assert.equal(
      op.inputs.find((p) => p.name === "subjectId")!.placeholder,
      "id",
    );
    assert.match(
      op.inputs.find((p) => p.name === "after")!.description,
      /ISO 8601 timestamp/,
    );
    assert.equal(op.inputs.find((p) => p.name === "tag")!.array, true);
    assert.equal(op.inputs.find((p) => p.name === "enabled")!.kind, "boolean");
  });

  it("recognizes multipart files and downloads", () => {
    const ops = generateExperimentalOperations(fixture());
    const upload = ops.find((op) => op.command === "attach-evidence")!;
    assert.deepEqual(upload.body, { type: "multipart", required: true });
    assert.equal(upload.inputs[0].kind, "file");
    assert.equal(upload.inputs[0].required, true);
    assert.equal(
      ops.find((op) => op.command === "fetch-report")!.download,
      true,
    );
  });

  it("handles promotion by removing the experimental path and marker", () => {
    const spec = fixture();
    spec.paths["/ping"] = spec.paths["/experimental/ping"];
    delete spec.paths["/experimental/ping"];
    assert(
      !generateExperimentalOperations(spec).some((op) => op.command === "ping"),
    );
  });

  it("rejects ambiguous names and flags during generation", () => {
    const missing = fixture();
    delete missing.paths["/experimental/ping"].get.operationId;
    assert.throws(() => generateExperimentalOperations(missing), /operationId/);
    const duplicate = fixture();
    duplicate.paths["/experimental/ping"].get.operationId = "try-something-new";
    assert.throws(() => generateExperimentalOperations(duplicate), /duplicate/);
    const collision = fixture();
    collision.paths["/experimental/ping"].get.parameters = [
      { name: "fooBar", in: "query" },
      { name: "foo-bar", in: "header" },
    ];
    assert.throws(
      () => generateExperimentalOperations(collision),
      /Conflicting.*--foo-bar/,
    );
  });

  it("rejects a marked operation outside the experimental namespace", () => {
    const spec = fixture();
    spec.paths["/controls"].get["x-vanta-experimental"] = true;
    assert.throws(
      () => generateExperimentalOperations(spec),
      /must use \/experimental\//,
    );
  });
});
