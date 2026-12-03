import { readFileSync } from "node:fs";
import { register } from "node:module";
import { isMainThread } from "node:worker_threads";

// Match the bundlers' text imports when running source with Node.
if (isMainThread) register(import.meta.url);

export function load(url, context, nextLoad) {
  if (url.endsWith(".md")) {
    return {
      format: "module",
      shortCircuit: true,
      source: `export default ${JSON.stringify(readFileSync(new URL(url), "utf8"))}`,
    };
  }
  return nextLoad(url, context);
}
