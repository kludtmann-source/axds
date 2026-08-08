import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { specFromIntent, extractJson, buildSystemPrompt, contractDigest } from "../src/intent/intent.mjs";
import { validate } from "../src/expander/expand.mjs";

const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
const schema = JSON.parse(readFileSync("dist/spec.schema.json", "utf8"));

let passed = 0;
async function test(name, fn) { await fn(); passed++; console.log(`ok   ${name}`); }

await test("Intent: extractJson toleriert Zaeune und Drumherum-Text", () => {
  assert.deepEqual(extractJson('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(extractJson('Hier die Spec:\n{"a":{"b":2}}\nViel Erfolg!'), { a: { b: 2 } });
  assert.throws(() => extractJson("kein json"), /kein JSON-Objekt/);
});

await test("Intent: System-Prompt enthaelt Schema + Vertraege, aber keine Templates", () => {
  const sys = buildSystemPrompt(registry, schema);
  assert.match(sys, /NIE HTML/);
  assert.ok(sys.includes('"$schema"'));
  assert.ok(sys.includes('"text-field"'));
  assert.ok(!sys.includes('"expansion"'), "Expansions-Templates gehen das LLM nichts an");
  assert.ok(!sys.includes('"@id:'), "Template-Interna duerfen nicht in den Prompt");
  assert.equal(Object.keys(contractDigest(registry)).length, Object.keys(registry.patterns).length);
});

await test("Intent: gueltige Modellantwort -> UI in Runde 0", async () => {
  const llm = async () => JSON.stringify({ pattern: "button", slots: { label: "Ok" } });
  const result = await specFromIntent("Ein Ok-Button", registry, schema, llm);
  assert.equal(result.ok, true);
  assert.equal(result.rounds, 0);
  assert.match(result.html, /<button ds-button="secondary" type="button">Ok<\/button>/);
});

await test("Intent: kaputte Modellantwort konvergiert ueber Fehler-Feedback", async () => {
  let calls = 0;
  const llm = async ({ user }) => {
    calls++;
    if (calls === 1) {
      // Runde 0: klassischer LLM-Fehler – erfundenes Attribut + fehlendes Label
      return JSON.stringify({ pattern: "text-field", attrs: { name: "email", color: "blau" }, slots: {} });
    }
    // Reparatur-Runde: Feedback muss Fehlercodes + Vertraege enthalten
    assert.match(user, /attr\.unknown/);
    assert.match(user, /slot\.required/);
    assert.match(user, /### Vertrag "text-field"/);
    return '```json\n' + JSON.stringify({ pattern: "text-field", attrs: { name: "email" }, slots: { label: "E-Mail" } }) + '\n```';
  };
  const result = await specFromIntent("E-Mail-Feld", registry, schema, llm);
  assert.equal(result.ok, true);
  assert.equal(result.rounds, 1);
  assert.equal(calls, 2);
  assert.match(result.html, /aria-describedby|<label for=/);
});

await test("Intent: lernresistentes Modell -> ok:false nach maxRounds, kein Markup", async () => {
  const llm = async () => JSON.stringify({ pattern: "tabelle" });
  const result = await specFromIntent("Eine Tabelle", registry, schema, llm, { maxRounds: 2 });
  assert.equal(result.ok, false);
  assert.equal(result.html, undefined);
});

await test("Intent: Pipeline stempelt Provenance (deterministisch via injizierter Zeit)", async () => {
  const llm = async () => JSON.stringify({ pattern: "button", slots: { label: "Ok" } });
  const now = () => new Date("2026-08-08T10:00:00.000Z");
  const result = await specFromIntent("Ein Ok-Button", registry, schema, llm, { model: "test-modell", now });
  const p = result.spec.provenance;
  assert.equal(p.producer, "llm");
  assert.equal(p.model, "test-modell");
  assert.match(p.promptVersion, /^fnv1a-[0-9a-f]{8}$/);
  assert.equal(p.schemaVersion, `${registry.version}+${registry.contentHash}`);
  assert.equal(p.repairRounds, 0);
  assert.equal(p.createdAt, "2026-08-08T10:00:00.000Z");
  // Die gestempelte Spec bleibt valide - provenance ist Vertragsbestandteil.
  assert.equal(validate(result.spec, registry).length, 0);
});

console.log(`\n${passed} Intent-Tests gruen.`);
