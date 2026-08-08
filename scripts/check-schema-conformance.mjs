/**
 * Schema-Soundness-Gate (Phase-2-Haertung): beweist die im README garantierte
 * Richtung "schema-valide ⇒ expandiert fehlerfrei" gegen ajv (draft 2020-12, strict).
 *
 *   1. dist/spec.schema.json kompiliert unter ajv strict.
 *   2. Gueltige Referenz-Specs: Schema UND Expander akzeptieren.
 *   3. Kaputte Specs (eine pro Fehlerklasse): BEIDE lehnen ab.
 *   4. Mutations-Soundness: systematische Verzerrungen der gueltigen Specs –
 *      keine Mutation darf vom Schema akzeptiert, aber vom Expander abgelehnt
 *      werden. (Die Umkehrung ist erlaubt: das Schema darf strenger sein.)
 */
import { readFileSync } from "node:fs";
import Ajv2020 from "ajv/dist/2020.js";
import { validate } from "../src/expander/expand.mjs";
import { GOLDEN_FIXTURES } from "../test/fixtures/fixtures.mjs";

const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
const schema = JSON.parse(readFileSync("dist/spec.schema.json", "utf8"));

const ajv = new Ajv2020.default({ strict: true, allErrors: true });
if (!ajv.validateSchema(schema)) {
  console.error("Schema selbst ungueltig unter ajv strict:", ajv.errors);
  process.exit(1);
}
const check = ajv.compile(schema);
console.log("ok   Schema kompiliert unter ajv (draft 2020-12, strict)");

const good = [
  ...GOLDEN_FIXTURES.map(({ specPath }) => JSON.parse(readFileSync(specPath, "utf8"))),
  { pattern: "button", slots: { label: "Ok" } },
  { pattern: "button", attrs: { variant: "primary", type: "submit", disabled: false }, slots: { label: "Senden" } },
  { pattern: "alert", attrs: { tone: "danger" }, slots: { content: "Frist!" } },
  { pattern: "checkbox", attrs: { name: "agb", required: true }, slots: { label: "AGB akzeptieren" } },
  { pattern: "text-field", attrs: { name: "iban", inputType: "email", required: true },
    slots: { label: "E-Mail", description: "Dienstlich.", error: "Ungueltig." } },
  { pattern: "form", attrs: { name: "f" }, slots: { title: "T", submitLabel: "Ok" },
    children: [{ pattern: "text-field", attrs: { name: "a" }, slots: { label: "A" } }] },
  { pattern: "select", attrs: { name: "art", required: true },
    slots: { label: "Art", options: [{ value: "a", label: "A" }, { value: "b", label: "B" }] } },
  { pattern: "radio-group", attrs: { name: "weg" },
    slots: { label: "Weg", error: "Bitte waehlen.", options: [{ value: "a", label: "A" }, { value: "b", label: "B" }] } },
  { pattern: "combobox", attrs: { name: "ort" },
    slots: { label: "Ort", description: "Tippen oder waehlen.", options: [{ value: "x", label: "X" }] } },
  { pattern: "textarea", attrs: { name: "text", required: true },
    slots: { label: "Text", description: "D", error: "E" } },
  // Provenance: Herkunft in der Spec, nicht expansionsrelevant.
  { pattern: "button", slots: { label: "Ok" },
    provenance: { producer: "llm", model: "claude-sonnet-4-5", promptVersion: "fnv1a-00000000",
      schemaVersion: "0.4.0+b0c703e4a5ad", repairRounds: 1, createdAt: "2026-08-08T10:00:00.000Z" } },
  { pattern: "button", slots: { label: "Ok" },
    provenance: { producer: "human", schemaVersion: "0.4.0", createdAt: "2026-08-08T10:00" } }
];
let fail = 0;
for (const [i, spec] of good.entries()) {
  const s = check(spec);
  const errs = validate(spec, registry);
  if (!s || errs.length) { fail++; console.error(`FAIL good[${i}]: schema=${s} expanderFehler=${errs.length}`); }
}
console.log(`ok   ${good.length} gueltige Specs: Schema und Expander akzeptieren beide${fail ? ` – ${fail} FEHLER` : ""}`);

const bad = [
  ["unbekanntes Pattern", { pattern: "tabelle", slots: {} }],
  ["fehlendes Label", { pattern: "text-field", attrs: { name: "x" }, slots: {} }],
  ["leeres Button-Label", { pattern: "button", slots: { label: "   " } }],
  ["leerer Feldname", { pattern: "text-field", attrs: { name: "" }, slots: { label: "IBAN" } }],
  ["unbekanntes Attribut", { pattern: "button", attrs: { color: "red" }, slots: { label: "Ok" } }],
  ["enum-Verstoss", { pattern: "alert", attrs: { tone: "fatal" }, slots: { content: "x" } }],
  ["Feldname mit Leerzeichen", { pattern: "text-field", attrs: { name: "iban nr" }, slots: { label: "IBAN" } }],
  ["Button in form geschmuggelt", { pattern: "form", attrs: { name: "f" }, slots: { title: "T", submitLabel: "Ok" },
    children: [{ pattern: "button", slots: { label: "X" } }] }],
  ["form ohne Kinder", { pattern: "form", attrs: { name: "f" }, slots: { title: "T", submitLabel: "Ok" }, children: [] }],
  ["unbekannter Spec-Key", { pattern: "button", slots: { label: "Ok" }, style: "rot" }],
  ["provenance mit unbekanntem Feld", { pattern: "button", slots: { label: "Ok" },
    provenance: { producer: "llm", schemaVersion: "x", createdAt: "2026-08-08T10:00", geheim: true } }],
  ["provenance mit unbekanntem Producer", { pattern: "button", slots: { label: "Ok" },
    provenance: { producer: "alien", schemaVersion: "x", createdAt: "2026-08-08T10:00" } }],
  ["provenance ohne Pflichtfelder", { pattern: "button", slots: { label: "Ok" },
    provenance: { producer: "llm" } }],
  ["provenance mit kaputtem Zeitstempel", { pattern: "button", slots: { label: "Ok" },
    provenance: { producer: "llm", schemaVersion: "x", createdAt: "gestern" } }],
  ["boolean als String", { pattern: "checkbox", attrs: { name: "x", required: "ja" }, slots: { label: "L" } }],
  ["select ohne Options", { pattern: "select", attrs: { name: "s" }, slots: { label: "L" } }],
  ["Options als String", { pattern: "select", attrs: { name: "s" }, slots: { label: "L", options: "a,b" } }],
  ["Option mit leerem value", { pattern: "select", attrs: { name: "s" }, slots: { label: "L", options: [{ value: " ", label: "A" }] } }],
  ["Option mit fremdem Key", { pattern: "select", attrs: { name: "s" }, slots: { label: "L", options: [{ value: "a", label: "A", icon: "x" }] } }],
  ["exakt doppelte Option", { pattern: "select", attrs: { name: "s" }, slots: { label: "L", options: [{ value: "a", label: "A" }, { value: "a", label: "A" }] } }],
  ["radio-group mit nur 1 Option", { pattern: "radio-group", attrs: { name: "r" }, slots: { label: "L", options: [{ value: "a", label: "A" }] } }]
];
let badFail = 0;
for (const [name, spec] of bad) {
  if (check(spec) || validate(spec, registry).length === 0) {
    badFail++; console.error(`FAIL bad "${name}": schemaAkzeptiert=${check(spec)} expanderFehler=${validate(spec, registry).length}`);
  }
}
console.log(`ok   ${bad.length} kaputte Specs: beide lehnen ab${badFail ? ` – ${badFail} FEHLER` : ""}`);

function* mutations(spec) {
  const s = JSON.stringify(spec);
  yield JSON.parse(s.replaceAll('"label"', '"labl"'));
  yield JSON.parse(s.replaceAll('"pattern"', '"patern"'));
  for (const tone of ["info", "success", "warning", "danger", "fatal"]) {
    yield { ...spec, attrs: { ...(spec.attrs ?? {}), tone } };
  }
  yield { ...spec, attrs: {} };
  yield { ...spec, slots: {} };
  yield { ...spec, children: [] };
  yield { ...spec, extra: 1 };
  if (spec.slots) for (const k of Object.keys(spec.slots)) {
    yield { ...spec, slots: { ...spec.slots, [k]: "" } };
    yield { ...spec, slots: { ...spec.slots, [k]: "  " } };
  }
  if (spec.attrs) for (const k of Object.keys(spec.attrs)) {
    yield { ...spec, attrs: { ...spec.attrs, [k]: true } };
    yield { ...spec, attrs: { ...spec.attrs, [k]: "zz 9" } };
  }
}
let tested = 0, unsound = 0;
for (const spec of good) {
  for (const m of mutations(spec)) {
    tested++;
    if (check(m) && validate(m, registry).length > 0) {
      unsound++;
      console.error("FAIL unsound – Schema akzeptiert, Expander lehnt ab:", JSON.stringify(m).slice(0, 160));
    }
  }
}
console.log(`ok   Soundness: ${tested} Mutationen, ${unsound} Verletzungen`);

if (fail || badFail || unsound) process.exit(1);
console.log("\nSchema-Konformitaet bewiesen: schema-valide ⇒ expandiert fehlerfrei.");
