import { readFileSync } from "node:fs";
import type { Registry } from "./types.js";

export * from "./types.js";
export { validateSpec } from "./validator.js";

/**
 * Loads the consolidated registry emitted by `npm run build:registry`.
 * The cast is deliberate: the registry build is the trusted producer, and the
 * schema export (`dist/spec.schema.json`) validates its own shape at build time.
 */
export function loadRegistry(path: string): Registry {
  return JSON.parse(readFileSync(path, "utf8")) as Registry;
}
