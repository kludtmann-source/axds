/** Schema-Export: Registry -> dist/spec.schema.json.
 *  Das JSON Schema ist das LLM-Gegenstueck zur Registry: Structured Output /
 *  Constrained Decoding gegen dieses Schema macht ungueltige Specs unemittierbar. */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { buildSchema } from "../src/schema/schema.mjs";

const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
const schema = buildSchema(registry);

mkdirSync("dist", { recursive: true });
writeFileSync("dist/spec.schema.json", JSON.stringify(schema, null, 2));
console.log(`spec.schema.json geschrieben (${Object.keys(schema.$defs).length - 1} Patterns, Quelle: Registry ${registry.version}/${registry.contentHash})`);
