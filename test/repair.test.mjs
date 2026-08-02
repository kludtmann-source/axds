import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { repairLoop, formatErrorsForLLM } from "../src/repair/repair.mjs";
import { validate } from "../src/expander/expand.mjs";

const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
let passed = 0;
function test(name, fn) { const r = fn(); if (r?.then) throw new Error("sync only"); passed++; console.log(`ok   ${name}`); }
async function atest(name, fn) { await fn(); passed++; console.log(`ok   ${name}`); }

await atest("Repair: gueltige Spec passiert in Runde 0, Markup kommt mit", async () => {
  const result = await repairLoop(
    { pattern: "button", slots: { label: "Ok" } }, registry,
    () => { throw new Error("propose darf nicht aufgerufen werden"); }
  );
  assert.equal(result.ok, true);
  assert.equal(result.rounds, 0);
  assert.match(result.html, /<button ds-button="secondary" type="button">Ok<\/button>/);
});

await atest("Repair: kaputte Spec konvergiert ueber Fehler-Feedback", async () => {
  const result = await repairLoop(
    { pattern: "text-field", attrs: { name: "x" }, slots: {} }, registry,
    ({ spec, errors }) => {
      assert.ok(errors.some(e => e.code === "slot.required"));
      return { ...spec, slots: { label: "IBAN" } };
    }
  );
  assert.equal(result.ok, true);
  assert.equal(result.rounds, 1);
  assert.equal(result.history.length, 1);
  assert.match(result.html, /<label for=/);
});

await atest("Repair: Loop gibt nach maxRounds auf – der Expander bleibt Autoritaet", async () => {
  let calls = 0;
  const result = await repairLoop(
    { pattern: "text-field", attrs: { name: "x" }, slots: {} }, registry,
    ({ spec }) => { calls++; return spec; },  // "LLM" lernt nichts
    { maxRounds: 2 }
  );
  assert.equal(result.ok, false);
  assert.equal(calls, 2);
  assert.equal(result.rounds, 2);
  assert.ok(result.history.at(-1).errors.length > 0);
});

test("Repair: Feedback enthaelt Paths, Codes und die Vertraege der benutzten Patterns", () => {
  const spec = {
    pattern: "form", attrs: { name: "f" }, slots: { title: "T", submitLabel: "Ok" },
    children: [{ pattern: "text-field", attrs: { name: "a b" }, slots: {} }]
  };
  const errors = validate(spec, registry);
  const feedback = formatErrorsForLLM(spec, errors, registry);
  assert.match(feedback, /\$\.children\[0\]\.slots\.label/);
  assert.match(feedback, /slot\.required/);
  assert.match(feedback, /### Vertrag "form"/);
  assert.match(feedback, /### Vertrag "text-field"/);
  assert.match(feedback, /NUR mit der korrigierten Spec/);
});

console.log(`\n${passed} Repair-Tests gruen.`);
