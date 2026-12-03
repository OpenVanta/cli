/** The small part of OpenAPI used to generate experimental CLI commands. */
type Schema = {
  $ref?: string;
  type?: string;
  format?: string;
  description?: string;
  enum?: unknown[];
  items?: Schema;
  properties?: Record<string, Schema>;
  required?: string[];
};
type Parameter = {
  $ref?: string;
  name: string;
  in: string;
  description?: string;
  required?: boolean;
  schema?: Schema;
};
type Media = { schema?: Schema };
type RequestBody = {
  $ref?: string;
  required?: boolean;
  content?: Record<string, Media>;
};
type Operation = {
  operationId?: string;
  summary?: string;
  description?: string;
  "x-vanta-experimental"?: boolean;
  parameters?: Parameter[];
  requestBody?: RequestBody;
  responses?: Record<
    string,
    { $ref?: string; content?: Record<string, Media> }
  >;
};
type HttpMethod =
  | "GET"
  | "POST"
  | "PUT"
  | "PATCH"
  | "DELETE"
  | "HEAD"
  | "OPTIONS";
export type ExperimentalSpec = {
  paths: Record<string, { parameters?: Parameter[] } & Record<string, unknown>>;
};

export type ExperimentalInput = {
  name: string;
  location: "path" | "query" | "header" | "body";
  flag: string;
  description: string;
  placeholder: string;
  required: boolean;
  array: boolean;
  kind: "string" | "boolean" | "page-size" | "file";
};

export type ExperimentalOperation = {
  command: string;
  description: string;
  method: HttpMethod;
  path: string;
  inputs: ExperimentalInput[];
  body?: { type: "json" | "multipart"; required: boolean };
  download: boolean;
};

export function kebabCase(value: string): string {
  return value
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1-$2")
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
}

/** Generate from operation IDs; experimental routes need no resource conventions. */
export function generateExperimentalOperations(
  spec: ExperimentalSpec,
): ExperimentalOperation[] {
  function resolve<T extends { $ref?: string }>(value: T): T {
    const seen = new Set<string>();
    while (value.$ref) {
      const ref = value.$ref;
      if (!ref.startsWith("#/") || seen.has(ref)) {
        throw new Error(`Unsupported experimental API reference: ${ref}`);
      }
      seen.add(ref);
      let target: unknown = spec;
      for (const part of ref.slice(2).split("/")) {
        target = (target as Record<string, unknown>)?.[
          part.replace(/~1/g, "/").replace(/~0/g, "~")
        ];
      }
      if (!target || typeof target !== "object") {
        throw new Error(`Missing experimental API reference: ${ref}`);
      }
      value = target as T;
    }
    return value;
  }

  function input(
    name: string,
    location: ExperimentalInput["location"],
    raw: Schema,
    required: boolean,
    description?: string,
  ): ExperimentalInput {
    const schema = resolve(raw);
    const array = schema.type === "array";
    const item = array ? resolve(schema.items ?? {}) : schema;
    const flag = kebabCase(name);
    const kind =
      item.format === "binary"
        ? "file"
        : item.type === "boolean"
          ? "boolean"
          : flag === "page-size"
            ? "page-size"
            : "string";
    const placeholder =
      kind === "file"
        ? "path"
        : kind === "boolean"
          ? "bool"
          : /id$/i.test(name) || /ids$/i.test(name)
            ? "id"
            : item.format === "date-time"
              ? "timestamp"
              : item.format === "date"
                ? "date"
                : /^(q|query|search)$/i.test(name)
                  ? "query"
                  : kind === "page-size"
                    ? "n"
                    : item.enum
                      ? flag
                      : "text";
    const details = [description ?? schema.description ?? name];
    if (item.enum) details.push(`Choices: ${item.enum.join(", ")}`);
    if (item.format === "date-time") details.push("ISO 8601 timestamp");
    if (array) details.push("(repeatable)");
    return {
      name,
      location,
      flag,
      description: details.join(". "),
      placeholder,
      required,
      array,
      kind,
    };
  }

  const operations: ExperimentalOperation[] = [];
  const names = new Set(["help"]);
  for (const [path, item] of Object.entries(spec.paths)) {
    for (const method of [
      "get",
      "post",
      "put",
      "patch",
      "delete",
      "head",
      "options",
    ]) {
      const op = item[method] as Operation | undefined;
      if (
        !op ||
        !(
          op["x-vanta-experimental"] === true ||
          path.startsWith("/experimental/")
        )
      )
        continue;
      if (!path.startsWith("/experimental/")) {
        throw new Error(
          `Experimental operation must use /experimental/: ${method} ${path}`,
        );
      }
      const command = kebabCase(op.operationId ?? "");
      if (!command || names.has(command)) {
        throw new Error(
          `Missing or duplicate experimental operationId: ${method} ${path}`,
        );
      }
      names.add(command);
      const params = new Map<string, Parameter>();
      for (const raw of [
        ...(item.parameters ?? []),
        ...(op.parameters ?? []),
      ]) {
        const param = resolve(raw);
        params.set(`${param.in}:${param.name}`, param);
      }
      const inputs = [...params.values()].map((param) => {
        if (!["path", "query", "header"].includes(param.in)) {
          throw new Error(
            `Unsupported experimental parameter location: ${param.in}`,
          );
        }
        return input(
          param.name,
          param.in as ExperimentalInput["location"],
          param.schema ?? {},
          param.required === true || param.in === "path",
          param.description,
        );
      });
      let body: ExperimentalOperation["body"];
      if (op.requestBody) {
        const request = resolve(op.requestBody);
        const content = request.content ?? {};
        if (content["application/json"]) {
          body = { type: "json", required: request.required === true };
        } else if (content["multipart/form-data"]) {
          body = { type: "multipart", required: request.required === true };
          const schema = resolve(content["multipart/form-data"].schema ?? {});
          for (const [name, raw] of Object.entries(schema.properties ?? {})) {
            inputs.push(
              input(
                name,
                "body",
                raw,
                request.required === true &&
                  (schema.required ?? []).includes(name),
              ),
            );
          }
        } else {
          throw new Error(
            `Unsupported experimental request body: ${method} ${path}`,
          );
        }
      }
      const download = Object.entries(op.responses ?? {}).some(
        ([status, raw]) =>
          /^2/.test(status) &&
          Object.entries(resolve(raw).content ?? {}).some(
            ([type, media]) =>
              resolve(media.schema ?? {}).format === "binary" ||
              !/json/.test(type),
          ),
      );
      const flags = new Set([
        "help",
        ...(body?.type === "json" ? ["json", "file"] : []),
        ...(download ? ["output"] : []),
      ]);
      for (const field of inputs) {
        if (!field.flag || flags.has(field.flag)) {
          throw new Error(
            `Conflicting experimental flag --${field.flag}: ${command}`,
          );
        }
        flags.add(field.flag);
      }
      operations.push({
        command,
        description: op.summary ?? op.description ?? op.operationId!,
        method: method.toUpperCase() as HttpMethod,
        path,
        inputs,
        body,
        download,
      });
    }
  }
  return operations.sort((a, b) => a.command.localeCompare(b.command));
}
