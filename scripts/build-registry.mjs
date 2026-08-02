/** Konsolidiert Patterns + Tokens zu dist/registry.json – der Single Source of Truth
 *  fuer Maschinen (Expander, MCP-Server, Skills). Versioniert + gehasht.
 *  Jede Pattern-Definition wird gegen das Meta-Schema validiert: Strukturfehler und
 *  tote Template-Referenzen failen hier, nicht erst im Rendering. */
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { validatePattern } from "./validate-pattern.mjs";

const patterns = {};
const schemaErrors = [];
for (const f of readdirSync("registry/patterns").sort()) {
  const def = JSON.parse(readFileSync(`registry/patterns/${f}`, "utf8"));
  for (const e of validatePattern(def, f)) schemaErrors.push(`${e.path}: ${e.message}`);
  const expected = f.replace(/\.json$/, "");
  if (def.pattern !== expected) schemaErrors.push(`${f}.pattern: Dateiname "${f}" und Pattern-Name "${def.pattern}" muessen uebereinstimmen.`);
  if (patterns[def.pattern]) throw new Error(`Doppeltes Pattern: ${def.pattern}`);
  patterns[def.pattern] = def;
}
if (schemaErrors.length) {
  console.error("Pattern-Schema-Validierung fehlgeschlagen:\n" + schemaErrors.map(e => `- ${e}`).join("\n"));
  process.exit(1);
}
const tokens = JSON.parse(readFileSync("registry/tokens.json", "utf8"));

const body = { patterns, tokens };
const hash = createHash("sha256").update(JSON.stringify(body)).digest("hex").slice(0, 12);
const registry = {
  $schema: "axds-registry/1",
  version: "0.3.0",
  contentHash: hash,
  ...body
};

mkdirSync("dist", { recursive: true });
writeFileSync("dist/registry.json", JSON.stringify(registry, null, 2));
console.log(`registry.json geschrieben (${Object.keys(patterns).length} Patterns, hash ${hash})`);
