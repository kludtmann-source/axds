/**
 * Repair-Loop-Demo: eine absichtlich kaputte Spec (wie sie ein LLM ohne
 * Schema-Zwang produzieren koennte) konvergiert ueber strukturiertes
 * Fehler-Feedback zu gueltigem, a11y-verdrahtetem Markup.
 *
 * Der `propose`-Schritt ist hier ein DETERMINISTISCHER Fixer, der nur auf
 * die Fehler-Codes reagiert – exakt die Information, die auch ein echtes
 * LLM bekaeme (siehe formatErrorsForLLM). Fuer den Anschluss eines echten
 * Modells: `propose` durch einen API-Call ersetzen, der `feedback` als
 * Prompt nutzt und JSON zurueckgibt – idealerweise constrained gegen
 * dist/spec.schema.json, dann ist Runde 1 garantiert die letzte.
 */
import { readFileSync } from "node:fs";
import { repairLoop } from "../src/repair/repair.mjs";

const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));

/* Kaputte Spec: 4 Fehlerklassen auf einmal.
   - text-field ohne Label (slot.required)
   - Feldname mit Leerzeichen (Registry-Constraint via pattern-Regel)
   - unbekanntes Attribut "color" (attr.unknown)
   - eingeschmuggelter Button in form (children.notAllowed) */
const brokenSpec = {
  pattern: "form",
  attrs: { name: "schaden" },
  slots: { title: "Schaden melden", submitLabel: "Absenden" },
  children: [
    { pattern: "text-field", attrs: { name: "iban nr", color: "red" }, slots: {} },
    { pattern: "button", slots: { label: "Extra-Button" } }
  ]
};

/* JSON-Path aus den Fehlern ("$.children[0].attrs.color") -> Elternobjekt + Key. */
function locate(root, path) {
  const segs = [...path.matchAll(/\.([\w-]+)|\[(\d+)\]/g)].map(m => m[1] ?? Number(m[2]));
  let parent = null, key = null, node = root;
  for (const s of segs) { parent = node; key = s; node = node?.[s]; }
  return { parent, key };
}

/** Deterministischer Fixer: reagiert ausschliesslich auf Fehler-Codes. */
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
        // e.path endet auf .slots.<name> – Platzhalter aus dem Vertrag waere
        // der naechste Schritt; hier: sprechender Text.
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
  // Indizes stabil halten: von hinten loeschen.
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
