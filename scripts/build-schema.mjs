/** Schema export: registry -> dist/spec.schema.json.
 *  The JSON Schema is the LLM counterpart to the registry: structured output /
 *  constrained decoding against this schema makes invalid specs unemittable. */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { buildSchema } from "../src/schema/schema.mjs";

const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
const schema = buildSchema(registry);

mkdirSync("dist", { recursive: true });
writeFileSync("dist/spec.schema.json", JSON.stringify(schema, null, 2));
console.log(`spec.schema.json geschrieben (${Object.keys(schema.$defs).length - 1} Patterns, Quelle: Registry ${registry.version}/${registry.contentHash})`);
