import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { buildSchema, CONSTRAINT_COMPILERS } from "../src/schema/schema.mjs";
import { CONSTRAINT_RULES } from "../src/expander/expand.mjs";

const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
let passed = 0;
function test(name, fn) { fn(); passed++; console.log(`ok   ${name}`); }

const schema = buildSchema(registry);

test("Schema: jedes Registry-Pattern hat ein $def + anySpec-Eintrag", () => {
  for (const p of Object.keys(registry.patterns)) {
    assert.ok(schema.$defs[p], `$defs.${p} fehlt`);
    assert.equal(schema.$defs[p].properties.pattern.const, p);
    assert.ok(schema.$defs.anySpec.anyOf.some(r => r.$ref === `#/$defs/${p}`));
  }
});

test("Schema: Determinismus – gleiche Registry => byte-identisches Schema", () => {
  assert.equal(JSON.stringify(buildSchema(registry)), JSON.stringify(buildSchema(registry)));
});

test("Schema: Compiler-Abdeckung – jede Expander-Regel hat einen Schema-Compiler", () => {
  for (const rule of Object.keys(CONSTRAINT_RULES)) {
    assert.ok(rule in CONSTRAINT_COMPILERS, `CONSTRAINT_COMPILERS.${rule} fehlt – Schema waere schwaecher als der Expander.`);
  }
});

test("Schema: Pflichtattribute und -slots landen in required", () => {
  const tf = schema.$defs["text-field"];
  assert.deepEqual(tf.properties.attrs.required, ["name"]);
  assert.deepEqual(tf.properties.slots.required, ["label"]);
  assert.ok(tf.required.includes("attrs"));
  assert.ok(tf.required.includes("slots"));
});

test("Schema: enums und defaults werden uebernommen", () => {
  const tone = schema.$defs.alert.properties.attrs.properties.tone;
  assert.deepEqual(tone.enum, ["info", "success", "warning", "danger"]);
  assert.equal(tone.default, "info");
});

test("Schema: A11y-Constraints sind in Keywords kompiliert, Message als description", () => {
  const label = schema.$defs["text-field"].properties.slots.properties.label;
  assert.equal(label.pattern, "\\S");
  assert.match(label.description, /Label/);
  const name = schema.$defs["text-field"].properties.attrs.properties.name;
  assert.equal(name.pattern, "^[A-Za-z][A-Za-z0-9_-]*$");
});

test("Schema: Governance – erlaubte Kinder als Refs, min als minItems, children required", () => {
  const form = schema.$defs.form;
  const refs = form.properties.children.items.anyOf.map(r => r.$ref);
  assert.deepEqual(refs, ["#/$defs/text-field", "#/$defs/textarea", "#/$defs/select", "#/$defs/radio-group", "#/$defs/combobox", "#/$defs/checkbox", "#/$defs/stack", "#/$defs/alert"]);
  assert.equal(form.properties.children.minItems, 1);
  assert.ok(form.required.includes("children"));
  // Kein freier Button in form – auf Schema-Ebene strukturell unmoeglich.
  assert.ok(!refs.includes("#/$defs/button"));
});

test("Schema: Patterns ohne Kinder kennen den children-Key gar nicht", () => {
  assert.equal(schema.$defs.button.properties.children, undefined);
  assert.equal(schema.$defs.button.additionalProperties, false);
});

test("Schema: Wildcard-Kinder (stack) referenzieren anySpec", () => {
  assert.deepEqual(schema.$defs.stack.properties.children.items, { $ref: "#/$defs/anySpec" });
});

test("Schema: additionalProperties ueberall false – unbekannte Keys unemittierbar", () => {
  for (const [name, def] of Object.entries(schema.$defs)) {
    if (name === "anySpec") continue;
    assert.equal(def.additionalProperties, false, name);
    for (const scope of ["attrs", "slots"]) {
      if (def.properties[scope]) assert.equal(def.properties[scope].additionalProperties, false, `${name}.${scope}`);
    }
  }
});

test("Schema: unbekannte Constraint-Regel failt hart statt still zu verwaessern", () => {
  const broken = structuredClone(registry);
  broken.patterns.button.a11y.constraints.push({ id: "x", rule: "kontrastCheck", target: "slots.label", message: "m" });
  assert.throws(() => buildSchema(broken), /keinen Schema-Compiler/);
});

test("Schema: Provenienz – Registry-Version und Hash stehen im Schema", () => {
  assert.match(schema.description, new RegExp(registry.contentHash));
});

console.log(`\n${passed} Schema-Tests gruen.`);
