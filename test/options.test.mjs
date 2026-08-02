/** Tests fuer die Phase-3-DSL-Erweiterung: Slot-Typ "options" + forEach +
 *  item-Scope + per-Item-IDs, und die neuen Patterns, die sie konsumieren. */
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { expand, validate, ExpansionError } from "../src/expander/expand.mjs";
import { validatePattern } from "../scripts/validate-pattern.mjs";

const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
let passed = 0;
function test(name, fn) { fn(); passed++; console.log(`ok   ${name}`); }

const OPTS = [{ value: "a", label: "Alpha" }, { value: "b", label: "Beta" }];

/* ---- Options-Validierung ---- */

test("Options: kein Array failt mit slot.type", () => {
  const errors = validate({ pattern: "select", attrs: { name: "x" }, slots: { label: "L", options: "a,b" } }, registry);
  assert.ok(errors.some(e => e.code === "slot.type"));
});

test("Options: leeres value/label, fremde Keys, exakte Duplikate failen", () => {
  const errors = validate({ pattern: "select", attrs: { name: "x" }, slots: { label: "L", options: [
    { value: " ", label: "Ok" },
    { value: "a", label: "" },
    { value: "b", label: "B", icon: "x" },
    { value: "c", label: "C" },
    { value: "c", label: "C" }
  ] } }, registry);
  assert.ok(errors.some(e => e.code === "option.value.nonempty"));
  assert.ok(errors.some(e => e.code === "option.label.nonempty"));
  assert.ok(errors.some(e => e.code === "option.unknownKey"));
  assert.ok(errors.some(e => e.code === "option.duplicate"));
});

test("Options: radio-group erzwingt min 2 – eine 'Gruppe' mit einer Option failt", () => {
  const errors = validate({ pattern: "radio-group", attrs: { name: "x" }, slots: { label: "L", options: [OPTS[0]] } }, registry);
  assert.ok(errors.some(e => e.code === "options.min"));
  assert.equal(validate({ pattern: "radio-group", attrs: { name: "x" }, slots: { label: "L", options: OPTS } }, registry).length, 0);
});

/* ---- forEach-Rendering ---- */

test("forEach: select rendert Optionen in Reihenfolge, escaped, mit value", () => {
  const html = expand({ pattern: "select", attrs: { name: "s" }, slots: { label: "L", options: [
    { value: "x", label: "<b>Fett</b>" }, { value: "y", label: "Normal" }
  ] } }, registry);
  assert.match(html, /<option value="x">&lt;b&gt;Fett&lt;\/b&gt;<\/option>\n\s*<option value="y">Normal<\/option>/);
});

test("forEach: per-Item-IDs verdrahten label[for] und input[id] PRO Option eindeutig", () => {
  const html = expand({ pattern: "radio-group", attrs: { name: "kontakt" }, slots: { label: "L", options: OPTS } }, registry);
  assert.match(html, /<input id="ds-radio-group-1-opt-0"[^>]*value="a"/);
  assert.match(html, /<label for="ds-radio-group-1-opt-0"/);
  assert.match(html, /<input id="ds-radio-group-1-opt-1"[^>]*value="b"/);
  const ids = [...html.matchAll(/id="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length, "IDs muessen dokumentweit eindeutig sein");
});

test("forEach: gemeinsamer Radio-name kommt EINMAL aus der Spec auf jede Option", () => {
  const html = expand({ pattern: "radio-group", attrs: { name: "kontakt" }, slots: { label: "L", options: OPTS } }, registry);
  assert.equal([...html.matchAll(/name="kontakt"/g)].length, 2);
});

test("Leere Elemente: textarea rendert einzeilig ohne Whitespace-VALUE", () => {
  const html = expand({ pattern: "textarea", attrs: { name: "t" }, slots: { label: "L" } }, registry);
  assert.match(html, /<textarea [^>]*><\/textarea>/);
});

/* ---- Carve-out: Combobox ---- */

test("Combobox: kanonisches Markup traegt das statische ARIA-Geruest (APG)", () => {
  const html = expand({ pattern: "combobox", attrs: { name: "ort" }, slots: { label: "Ort", options: OPTS } }, registry);
  assert.match(html, /role="combobox"/);
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /aria-controls="ds-combobox-1-list"/);
  assert.match(html, /aria-autocomplete="list"/);
  assert.match(html, /<ul id="ds-combobox-1-list"[^>]*role="listbox"[^>]*hidden(?:\s|>)/);
  assert.match(html, /<li id="ds-combobox-1-opt-0"[^>]*role="option"[^>]*data-value="a"/);
});

test("Combobox: als Carve-out markiert (a11y.native null + carveOut-Daten)", () => {
  const def = registry.patterns.combobox;
  assert.equal(def.a11y.native, null);
  assert.ok(def.a11y.carveOut.reason);
  assert.ok(Array.isArray(def.a11y.carveOut.runtimeManaged));
  // ... und es ist der EINZIGE: alle anderen Patterns benennen ihr natives Fundament.
  for (const [name, d] of Object.entries(registry.patterns)) {
    if (name !== "combobox") assert.ok(d.a11y?.native, `${name} muss a11y.native deklarieren`);
  }
});

/* ---- Governance ---- */

test("Governance: form akzeptiert die neuen Feld-Patterns", () => {
  const spec = { pattern: "form", attrs: { name: "f" }, slots: { title: "T", submitLabel: "Ok" }, children: [
    { pattern: "select", attrs: { name: "s" }, slots: { label: "S", options: OPTS } },
    { pattern: "radio-group", attrs: { name: "r" }, slots: { label: "R", options: OPTS } },
    { pattern: "textarea", attrs: { name: "t" }, slots: { label: "T" } },
    { pattern: "combobox", attrs: { name: "c" }, slots: { label: "C", options: OPTS } }
  ] };
  assert.equal(validate(spec, registry).length, 0);
});

test("Governance: fehlende Options failen hart (slot.required)", () => {
  assert.throws(
    () => expand({ pattern: "select", attrs: { name: "s" }, slots: { label: "S" } }, registry),
    err => err instanceof ExpansionError && err.errors.some(e => e.code === "slot.required")
  );
});

/* ---- Meta-Schema: forEach/options abgesichert ---- */

test("Meta-Schema: forEach auf Nicht-Options-Slot failt", () => {
  const errs = validatePattern({
    pattern: "x", version: "1.0.0",
    spec: { slots: { label: { type: "text" } } },
    expansion: { el: "ul", children: [{ forEach: "slots.label", children: [{ el: "li", text: "{item.label}" }] }] }
  });
  assert.ok(errs.some(e => /Typ "options"/.test(e.message)));
});

test("Meta-Schema: item-Referenz ausserhalb von forEach failt", () => {
  const errs = validatePattern({
    pattern: "x", version: "1.0.0",
    spec: { slots: {} },
    expansion: { el: "span", text: "{item.label}" }
  });
  assert.ok(errs.some(e => /nur innerhalb von forEach/.test(e.message)));
});

test("Meta-Schema: Options-Slot als Text konsumiert failt", () => {
  const errs = validatePattern({
    pattern: "x", version: "1.0.0",
    spec: { slots: { options: { type: "options" } } },
    expansion: { el: "span", text: "{slots.options}" }
  });
  assert.ok(errs.some(e => /nur per forEach/.test(e.message)));
});

test("Meta-Schema: unbekannter item-Key und Text-Constraint auf Options-Slot failen", () => {
  const errs = validatePattern({
    pattern: "x", version: "1.0.0",
    spec: { slots: { options: { type: "options" } } },
    a11y: { constraints: [{ id: "x.o", rule: "nonEmptyText", target: "slots.options", message: "m" }] },
    expansion: { el: "ul", children: [{ forEach: "slots.options", children: [{ el: "li", text: "{item.icon}" }] }] }
  });
  assert.ok(errs.some(e => /kennt nur value\/label/.test(e.message)));
  assert.ok(errs.some(e => /nicht anwendbar/.test(e.message)));
});

console.log(`\n${passed} Options/forEach-Tests gruen.`);
