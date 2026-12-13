/**
 * Repair loop demo: a deliberately broken spec (as an LLM without schema
 * enforcement might produce) converges via structured error feedback into
 * valid, a11y-wired markup.
 *
 * The `propose` step here is a DETERMINISTIC fixer that only reacts to the
 * error codes – exactly the information a real LLM would get too (see
 * formatErrorsForLLM). To wire up a real model: replace `propose` with an
 * API call that uses `feedback` as the prompt and returns JSON – ideally
 * constrained against dist/spec.schema.json, so that round 1 is guaranteed
 * to be the last.
 */
import { readFileSync } from "node:fs";
import { repairLoop } from "../src/repair/repair.mjs";

const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));

/* Broken spec: 4 error classes at once.
   - text-field without a label (slot.required)
   - field name with a space (registry constraint via pattern rule)
   - unknown attribute "color" (attr.unknown)
   - a button smuggled into the form (children.notAllowed) */
const brokenSpec = {
  pattern: "form",
  attrs: { name: "schaden" },
  slots: { title: "Schaden melden", submitLabel: "Absenden" },
  children: [
    { pattern: "text-field", attrs: { name: "iban nr", color: "red" }, slots: {} },
    { pattern: "button", slots: { label: "Extra-Button" } }
  ]
};

/* JSON path from the errors ("$.children[0].attrs.color") -> parent object + key. */
function locate(root, path) {
  const segs = [...path.matchAll(/\.([\w-]+)|\[(\d+)\]/g)].map(m => m[1] ?? Number(m[2]));
  let parent = null, key = null, node = root;
  for (const s of segs) { parent = node; key = s; node = node?.[s]; }
  return { parent, key };
}

/** Deterministic fixer: reacts exclusively to error codes. */
function mechanicalPropose({ spec, errors }) {
  const next = structuredClone(spec);
  const toDeleteChildren = [];
  for (const e of errors) {
    const { parent, key } = locate(next, e.path);
    if (parent == null) continue;
    switch (e.code) {
      case "attr.unknown":
      case "spec.unknownKey":
      case "slot.unknown":
        delete parent[key];
        break;
      case "slot.required":
        // e.path ends in .slots.<name> – a placeholder from the contract would
        // be the next step; here: human-readable text.
        parent[key] = key === "label" ? "Feld-Label" : `TODO: ${key}`;
        break;
      case "text-field.name.identifier":
        parent[key] = String(parent[key]).trim().replace(/^[^A-Za-z]+/, "").replace(/[^A-Za-z0-9_-]+/g, "-");
        break;
      case "children.notAllowed":
        toDeleteChildren.push({ parent, key });
        break;
    }
  }
  // Keep indices stable: delete from the back.
  for (const { parent, key } of toDeleteChildren.sort((a, b) => b.key - a.key)) {
    parent.splice(key, 1);
  }
  return next;
}

const result = await repairLoop(brokenSpec, registry, mechanicalPropose, {
  maxRounds: 3,
  onRound: ({ round, errors }) => {
    console.log(`Runde ${round}: ${errors.length} Fehler`);
    for (const e of errors) console.log(`  - [${e.code}] ${e.path}`);
  }
});

if (result.ok) {
  console.log(`\nKonvergiert nach ${result.rounds} Reparaturrunde(n). Kanonisches Markup:\n`);
  console.log(result.html);
} else {
  console.error(`\nNicht konvergiert nach ${result.rounds} Runden. Verbleibende Fehler:`);
  for (const e of result.history.at(-1).errors) console.error(`  - [${e.code}] ${e.path}: ${e.message}`);
  process.exit(1);
}
