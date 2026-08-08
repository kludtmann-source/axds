/** Intent-Provider: die Enhancement-Leiter als Konfiguration.
 *  Alle Transporte injizierbar - kein Netz, kein Chrome im Test. */
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createProvider, PROVIDER_KINDS, offlineProvider, anthropicProvider, onDeviceProvider } from "../src/intent/providers.mjs";
import { DEMO_EXAMPLES } from "../src/intent/demo-parser.mjs";
import { buildSchema } from "../src/schema/schema.mjs";

const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
const schema = buildSchema(registry);

let passed = 0;
async function test(name, fn) { await fn(); passed++; console.log(`ok   ${name}`); }

await test("Provider: Fabrik kennt genau die drei Leiter-Stufen", async () => {
  assert.deepEqual(PROVIDER_KINDS.sort(), ["anthropic", "offline", "on-device"].sort());
  assert.throws(() => createProvider("magie", {}), /Unbekannter Provider/);
});

await test("offline: bekannter Intent konvergiert deterministisch in Runde 0", async () => {
  const p = offlineProvider({ registry });
  const r = await p.produce(DEMO_EXAMPLES[0]);
  assert.equal(r.ok, true);
  assert.equal(r.rounds, 0);
  assert.match(r.html, /<form ds-form/);
});

await test("offline: Unverstandenes ist ein ehrliches null, keine Halluzination", async () => {
  const p = offlineProvider({ registry });
  const r = await p.produce("xyzzy quux blorb");
  assert.equal(r.ok, false);
  assert.match(r.reason, /nicht verstanden/);
});

await test("anthropic: injizierter fetch, Spec wird gestempelt (provenance)", async () => {
  const fetchImpl = async () => ({
    ok: true,
    json: async () => ({ content: [{ type: "text", text: JSON.stringify({ pattern: "button", slots: { label: "Ok" } }) }] }),
  });
  const p = anthropicProvider({ registry, schema, apiKey: "test-key", model: "test-modell", fetchImpl });
  const r = await p.produce("Ein Ok-Button");
  assert.equal(r.ok, true);
  assert.equal(r.spec.provenance.producer, "llm");
  assert.equal(r.spec.provenance.model, "test-modell");
});

await test("anthropic: ohne apiKey harter Fehler beim Erzeugen, nicht erst beim Aufruf", async () => {
  assert.throws(() => anthropicProvider({ registry, schema, model: "m" }), /apiKey/);
});

await test("on-device: ohne LanguageModel-Global ehrlich nicht verfuegbar", async () => {
  const p = onDeviceProvider({ registry, schema, languageModel: undefined });
  assert.equal(await p.availability(), "unavailable");
  const r = await p.produce("Ein Ok-Button");
  assert.equal(r.ok, false);
  assert.match(r.reason, /nicht verfuegbar/);
});

await test("on-device: downloadable ist nicht available - Provider wartet nicht heimlich", async () => {
  const languageModel = { availability: async () => "downloadable", create: async () => { throw new Error("nie"); } };
  const p = onDeviceProvider({ registry, schema, languageModel });
  const r = await p.produce("Ein Ok-Button");
  assert.equal(r.ok, false);
  assert.match(r.reason, /downloadable/);
});

await test("on-device: verfuegbares Modell laeuft durch Pipeline + responseConstraint", async () => {
  let constraintSeen = null;
  const languageModel = {
    availability: async () => "available",
    create: async () => ({
      prompt: async (_user, opts) => {
        constraintSeen = opts?.responseConstraint;
        return JSON.stringify({ pattern: "button", slots: { label: "Ok" } });
      },
      destroy: () => {},
    }),
  };
  const p = onDeviceProvider({ registry, schema, languageModel });
  const r = await p.produce("Ein Ok-Button");
  assert.equal(r.ok, true);
  assert.equal(constraintSeen, schema, "das exportierte Schema ist der responseConstraint");
  assert.equal(r.spec.provenance.model, "gemini-nano (prompt-api)");
});

console.log(`\n${passed} Provider-Tests gruen.`);
