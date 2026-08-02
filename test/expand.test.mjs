import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { expand, validate, ExpansionError, CONSTRAINT_RULES } from "../src/expander/expand.mjs";
import { validatePattern } from "../scripts/validate-pattern.mjs";

const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
let passed = 0;
function test(name, fn) { fn(); passed++; console.log(`ok   ${name}`); }

test("Button expandiert zu plain semantischem HTML mit ds-Attribut, ohne Wrapper", () => {
  const html = expand({ pattern: "button", attrs: { variant: "primary", type: "submit" }, slots: { label: "Absenden" } }, registry);
  assert.equal(html, `<button ds-button="primary" type="submit">Absenden</button>`);
});

test("Determinismus: gleiche Spec => byte-identisches Markup", () => {
  const spec = JSON.parse(readFileSync("specs/schaden-melden.json", "utf8"));
  assert.equal(expand(spec, registry), expand(spec, registry));
});

test("A11y-Verdrahtung: Label/for, describedby, aria-invalid kommen automatisch", () => {
  const html = expand({
    pattern: "text-field",
    attrs: { name: "iban" },
    slots: { label: "IBAN", description: "Ohne Leerzeichen.", error: "Ungültige IBAN." }
  }, registry);
  assert.match(html, /<label for="(ds-text-field-1-input)"/);
  assert.match(html, /id="ds-text-field-1-input"/);
  assert.match(html, /aria-invalid="true"/);
  assert.match(html, /aria-describedby="ds-text-field-1-desc ds-text-field-1-err"/);
});

test("Harter Fail: fehlendes Label ist keine Warnung, sondern ein Fehler", () => {
  assert.throws(
    () => expand({ pattern: "text-field", attrs: { name: "x" }, slots: {} }, registry),
    err => err instanceof ExpansionError && err.errors.some(e => e.code === "slot.required")
  );
});

test("Harter Fail: leeres Button-Label triggert Registry-Constraint", () => {
  assert.throws(
    () => expand({ pattern: "button", slots: { label: "   " } }, registry),
    err => err instanceof ExpansionError && err.errors.some(e => e.code === "button.label.nonempty")
  );
});

test("Governance: Button als Kind von form ist nicht erlaubt", () => {
  const errors = validate({
    pattern: "form",
    attrs: { name: "f" },
    slots: { title: "T", submitLabel: "Ok" },
    children: [{ pattern: "button", slots: { label: "Schmuggelware" } }]
  }, registry);
  assert.ok(errors.some(e => e.code === "children.notAllowed"));
});

test("Governance: unbekannte Attribute failen hart statt still ignoriert zu werden", () => {
  const errors = validate({ pattern: "button", attrs: { color: "red" }, slots: { label: "Ok" } }, registry);
  assert.ok(errors.some(e => e.code === "attr.unknown"));
});

test("Governance produktiv: ungueltiger Feldname (Leerzeichen) failt via pattern-Regel", () => {
  assert.throws(
    () => expand({ pattern: "text-field", attrs: { name: "iban nr" }, slots: { label: "IBAN" } }, registry),
    err => err instanceof ExpansionError && err.errors.some(e => e.code === "text-field.name.identifier")
  );
  // gueltiger Name bleibt fehlerfrei
  assert.equal(validate({ pattern: "text-field", attrs: { name: "iban-nr" }, slots: { label: "IBAN" } }, registry).length, 0);
});

test("Governance: leerer Feldname rutscht nicht an der pattern-Regel vorbei", () => {
  const errors = validate({ pattern: "text-field", attrs: { name: "" }, slots: { label: "IBAN" } }, registry);
  assert.ok(errors.some(e => e.code === "text-field.name.identifier"));
});

test("Tone->Role-Binding kommt aus der Registry, nicht vom Aufrufer", () => {
  const danger = expand({ pattern: "alert", attrs: { tone: "danger" }, slots: { content: "Frist läuft ab." } }, registry);
  const info = expand({ pattern: "alert", attrs: { tone: "info" }, slots: { content: "Alles gut." } }, registry);
  assert.match(danger, /role="alert"/);
  assert.match(info, /role="status"/);
});

test("Escaping: Slot-Text kann kein Markup injizieren", () => {
  const html = expand({ pattern: "button", slots: { label: `<img src=x onerror=alert(1)>` } }, registry);
  assert.ok(!html.includes("<img"));
  assert.ok(html.includes("&lt;img"));
});

test("Komplett-Spec expandiert fehlerfrei", () => {
  const spec = JSON.parse(readFileSync("specs/schaden-melden.json", "utf8"));
  const html = expand(spec, registry);
  assert.match(html, /aria-labelledby="ds-form-1-title"/);
  assert.match(html, /<h2 id="ds-form-1-title"/);
  assert.match(html, /type="submit"/);
});

/* ---- Meta-Schema: die Registry gegen sich selbst abgesichert ---- */

test("Meta-Schema: alle ausgelieferten Patterns sind schema-konform", () => {
  for (const def of Object.values(registry.patterns)) {
    const errs = validatePattern(def, def.pattern);
    assert.equal(errs.length, 0, `Pattern ${def.pattern}: ${errs.map(e => e.path + " " + e.message).join("; ")}`);
  }
});

test("Meta-Schema: Template-Referenz auf undeklarierten Slot failt", () => {
  const errs = validatePattern({
    pattern: "x", version: "1.0.0",
    spec: { slots: { label: { type: "text", required: true } } },
    expansion: { el: "span", text: "{slots.tippfehler}" }
  });
  assert.ok(errs.some(e => /unbekannten Slot "tippfehler"/.test(e.message)));
});

test("Meta-Schema: dangling aria-describedby-ID wird erkannt", () => {
  const errs = validatePattern({
    pattern: "x", version: "1.0.0",
    spec: { slots: { label: { type: "text", required: true } } },
    expansion: { el: "input", attrs: { "aria-describedby": { joinIds: [{ key: "gibtsnicht", if: "true" }] } } }
  });
  assert.ok(errs.some(e => /dangling ID/.test(e.message)));
});

test("Meta-Schema: unbekannte map-Referenz und unbekannte Constraint-Regel failen", () => {
  const mapErr = validatePattern({
    pattern: "x", version: "1.0.0",
    spec: { attrs: { tone: { enum: ["info"], default: "info" } } },
    expansion: { el: "div", attrs: { role: { map: "fehltMap", key: "attrs.tone" } } }
  });
  assert.ok(mapErr.some(e => /unbekannte Map "fehltMap"/.test(e.message)));

  const ruleErr = validatePattern({
    pattern: "x", version: "1.0.0",
    spec: { slots: { label: { type: "text" } } },
    a11y: { constraints: [{ id: "x.r", rule: "erfundeneRegel", target: "slots.label", message: "m" }] },
    expansion: { el: "span", text: "{slots.label}" }
  });
  assert.ok(ruleErr.some(e => /Unbekannte Regel "erfundeneRegel"/.test(e.message)));
});

test("Meta-Schema: enum-Default ausserhalb des enums failt", () => {
  const errs = validatePattern({
    pattern: "x", version: "1.0.0",
    spec: { attrs: { variant: { enum: ["a", "b"], default: "c" } } },
    expansion: { el: "span" }
  });
  assert.ok(errs.some(e => /nicht im enum/.test(e.message)));
});

/* ---- Erweiterte Constraint-Regeln ---- */

test("Constraint-Regeln: minLength/maxLength/pattern verhalten sich wie erwartet", () => {
  assert.equal(CONSTRAINT_RULES.minLength("ab", { value: 3 }), true);
  assert.equal(CONSTRAINT_RULES.minLength("abc", { value: 3 }), false);
  assert.equal(CONSTRAINT_RULES.maxLength("abcd", { value: 3 }), true);
  assert.equal(CONSTRAINT_RULES.pattern("nicht-hex", { value: "^#[0-9a-f]{6}$" }), true);
  assert.equal(CONSTRAINT_RULES.pattern("#00aaff", { value: "^#[0-9a-f]{6}$" }), false);
});

test("Interpolation: Slot-/Attr-Keys mit Bindestrich und Ziffer werden aufgeloest", () => {
  const errs = validatePattern({
    pattern: "x", version: "1.0.0",
    spec: { slots: { "line-2": { type: "text" } }, attrs: { "col2": { type: "string" } } },
    expansion: { el: "p", attrs: { "data-col": "{attrs.col2}" }, text: "{slots.line-2}" }
  });
  assert.equal(errs.length, 0, errs.map(e => e.path + " " + e.message).join("; "));
});

console.log(`\n${passed} Tests gruen.`);
