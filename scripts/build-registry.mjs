/** Consolidates patterns + tokens into dist/registry.json – the single source of truth
 *  for machines (expander, MCP server, skills). Versioned + hashed.
 *  Each pattern definition is validated against the meta-schema: structural errors and
 *  dangling template references fail here, not only at render time. */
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
// Both governance directions must agree: if a pattern declares it
// may only stand under X, then X must also allow this pattern as a child.
// Otherwise the declaration would be a pious wish instead of a rule.
for (const def of Object.values(patterns)) {
  for (const parent of def.spec?.parent ?? []) {
    const pDef = patterns[parent];
    if (!pDef) {
      schemaErrors.push(`${def.pattern}.spec.parent: unbekanntes Eltern-Pattern "${parent}".`);
      continue;
    }
    const allowed = pDef.spec?.children?.allowed;
    if (!Array.isArray(allowed) || (!allowed.includes(def.pattern) && !allowed.includes("*"))) {
      schemaErrors.push(
        `${def.pattern}.spec.parent: "${parent}" laesst "${def.pattern}" nicht als Kind zu ` +
        `– parent und children.allowed muessen sich decken.`
      );
    }
  }
}

if (schemaErrors.length) {
  console.error("Pattern-Schema-Validierung fehlgeschlagen:\n" + schemaErrors.map(e => `- ${e}`).join("\n"));
  process.exit(1);
}
const tokens = JSON.parse(readFileSync("registry/tokens.json", "utf8"));

// Semantics are the consumption layer AND the design-decision layer:
// every semantic token MUST carry its decision as $description
// (DTCG standard field). A token without a rationale is a build error here,
// not a documentation gap – the same error culture as for labels and constraints.
(function requireDescriptions(node, path) {
  for (const [key, val] of Object.entries(node)) {
    if (key.startsWith("$")) continue;
    if (val && typeof val === "object" && "$value" in val) {
      const desc = val.$description;
      if (typeof desc !== "string" || desc.trim().length < 20) {
        schemaErrors.push(`tokens.semantic.${[...path, key].join(".")}: $description fehlt oder ist zu duenn (< 20 Zeichen) – jedes semantische Token dokumentiert seine Design-Entscheidung.`);
      }
    } else if (val && typeof val === "object") {
      requireDescriptions(val, [...path, key]);
    }
  }
})(tokens.semantic ?? {}, []);

if (schemaErrors.length) {
  console.error("Token-Validierung fehlgeschlagen:\n" + schemaErrors.map(e => `- ${e}`).join("\n"));
  process.exit(1);
}

const body = { patterns, tokens };
const hash = createHash("sha256").update(JSON.stringify(body)).digest("hex").slice(0, 12);
// Version from package.json instead of a separately maintained constant – two truths
// about the same number is one truth too many.
const { version } = JSON.parse(readFileSync("package.json", "utf8"));

const registry = {
  $schema: "axds-registry/1",
  version,
  contentHash: hash,
  ...body
};

mkdirSync("dist", { recursive: true });
writeFileSync("dist/registry.json", JSON.stringify(registry, null, 2));
console.log(`registry.json geschrieben (${Object.keys(patterns).length} Patterns, hash ${hash})`);
