import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { expand, validate, ExpansionError, CONSTRAINT_RULES } from "../src/expander/expand.mjs";
import { validatePattern } from "../scripts/validate-pattern.mjs";
import { formatErrorsForLLM } from "../src/repair/repair.mjs";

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

/* ---- Preformatierter Inhalt: Whitespace ist Wert, nicht Layout ---- */

test("Einrueckung: <pre>-Inhalt bleibt byte-identisch, egal wie tief verschachtelt", () => {
  const code = "{\n  \"a\": 1,\n    \"b\": 2\n}";
  const shallow = expand({ pattern: "code-sample", slots: { code } }, registry);
  const deep = expand({
    pattern: "page",
    children: [{
      pattern: "section", slots: { title: "T" },
      children: [{ pattern: "split", children: [{ pattern: "code-sample", slots: { code } }] }]
    }]
  }, registry);
  const inner = html => html.split("<pre>")[1].split("</pre>")[0].replaceAll("&quot;", '"');
  assert.equal(inner(shallow), code, "flach: Slot-Text unveraendert");
  assert.equal(inner(deep), code, "tief verschachtelt: Slot-Text ebenfalls unveraendert");
});

test("Einrueckung: Markup AUSSERHALB des pre wird weiterhin normal eingerueckt", () => {
  const html = expand({
    pattern: "section", attrs: { tone: "plain" }, slots: { title: "T" },
    children: [{ pattern: "code-sample", slots: { caption: "C", code: "x\ny" } }]
  }, registry);
  assert.match(html, /\n {2}<figure ds-code-sample="dark">/);
  assert.match(html, /\n {4}<figcaption>C<\/figcaption>/);
  assert.match(html, /\n {4}<pre>x\ny<\/pre>/);
});

/* ---- Link: XSS-Prophylaxe als Registry-Daten ---- */

test("Link: javascript:/data:/http: sind strukturell unemittierbar", () => {
  for (const href of ["javascript:alert(1)", "data:text/html,<script>", "http://unsicher.example"]) {
    const errs = validate({ pattern: "link", attrs: { href }, slots: { label: "Mehr erfahren" } }, registry);
    assert.ok(errs.some(e => e.code === "link.href.scheme"), `"${href}" haette abgelehnt werden muessen`);
  }
  for (const href of ["https://example.org/a", "#anker", "./studio.html"]) {
    assert.equal(validate({ pattern: "link", attrs: { href }, slots: { label: "Mehr erfahren" } }, registry).length, 0, href);
  }
});

test("Vertrag: jedes pattern-constrainte Attribut liefert ein gueltiges sample mit", () => {
  let checked = 0;
  for (const def of Object.values(registry.patterns)) {
    for (const c of def.a11y?.constraints ?? []) {
      if (c.rule !== "pattern") continue;
      const [scope, key] = c.target.split(".");
      if (scope !== "attrs") continue;
      const aDef = def.spec.attrs[key];
      assert.ok(aDef.sample !== undefined, `${def.pattern}.${key} braucht ein sample`);
      assert.ok(new RegExp(c.value).test(aDef.sample), `${def.pattern}.${key}: sample verletzt die eigene Regel`);
      checked++;
    }
  }
  assert.ok(checked >= 8, `zu wenige geprueft (${checked})`);
});

/* ---- Formular in der Seiten-Welt + Umkehr-Index im Repair-Feedback ---- */

test("Governance-Luecke geschlossen: form ist in section zulaessig (Screen mit Formular)", () => {
  const spec = {
    pattern: "page",
    children: [{
      pattern: "section", slots: { title: "Vertragsauswahl" },
      children: [{
        pattern: "form", attrs: { name: "vertragsauswahl" },
        slots: { title: "Vertrag wählen", submitLabel: "Weiter" },
        children: [{
          pattern: "radio-group", attrs: { name: "vertrag", required: true },
          slots: {
            label: "Welcher Vertrag?",
            options: [
              { value: "top-premium", label: "Top Premium" },
              { value: "premium", label: "Premium – 5 € teurer" },
              { value: "classic", label: "Classic – 15 € teurer" }
            ]
          }
        }]
      }]
    }]
  };
  assert.equal(validate(spec, registry).length, 0, "page > section > form muss validieren");
  assert.match(expand(spec, registry), /<form ds-form name="vertragsauswahl"/);
});

test("children.notAllowed traegt das abgelehnte Pattern strukturiert mit", () => {
  const errs = validate({ pattern: "page", children: [{ pattern: "form", attrs: { name: "x" }, slots: { title: "T", submitLabel: "S" }, children: [{ pattern: "text-field", attrs: { name: "f" }, slots: { label: "F" } }] }] }, registry);
  const e = errs.find(x => x.code === "children.notAllowed");
  assert.ok(e, "form direkt in page bleibt verboten");
  assert.equal(e.child, "form");
});

test("Repair-Feedback: Umkehr-Index sagt, wo das abgelehnte Pattern stehen DARF", () => {
  const bad = { pattern: "page", children: [{ pattern: "form", attrs: { name: "x" }, slots: { title: "T", submitLabel: "S" }, children: [{ pattern: "text-field", attrs: { name: "f" }, slots: { label: "F" } }] }] };
  const fb = formatErrorsForLLM(bad, validate(bad, registry), registry);
  assert.match(fb, /Umkehr-Index/);
  assert.match(fb, /"form" ist zulaessig in: .*section/);
  assert.match(fb, /oder als Wurzel/);
});

/* ---- Beispiel-Katalog: jede ausgelieferte Spec muss gueltig sein ---- */

test("Beispiele: jede Spec im Katalog validiert und expandiert", () => {
  const katalog = JSON.parse(readFileSync("specs/examples/index.json", "utf8")).examples;
  assert.ok(katalog.length >= 5, "Katalog soll mehrere Faelle anbieten");
  const ids = katalog.map(e => e.id);
  assert.equal(new Set(ids).size, ids.length, "IDs muessen eindeutig sein");
  for (const e of katalog) {
    for (const feld of ["id", "file", "title", "description", "patterns"]) {
      assert.ok(e[feld], `Katalogeintrag "${e.id}" ohne "${feld}"`);
    }
    const spec = JSON.parse(readFileSync(e.file, "utf8"));
    const errs = validate(spec, registry);
    assert.equal(errs.length, 0, `${e.id}: ${errs.map(x => `[${x.code}] ${x.path}`).join("; ")}`);
    assert.ok(expand(spec, registry).length > 0);
  }
  // Der Startfall ist bewusst generisch, nicht die Fachdomaene.
  assert.equal(katalog[0].id, "kontakt");
});

test("Provenance: nicht expansionsrelevant - byte-identisches Markup mit und ohne", () => {
  const spec = { pattern: "button", slots: { label: "Ok" } };
  const stamped = { ...spec, provenance: { producer: "llm", model: "m", promptVersion: "fnv1a-0",
    schemaVersion: "0.4.0", repairRounds: 0, createdAt: "2026-08-08T10:00:00.000Z" } };
  assert.equal(expand(stamped, registry), expand(spec, registry));
});

test("Provenance: kaputter Block wird strukturiert abgelehnt", () => {
  const errs = validate({ pattern: "button", slots: { label: "Ok" },
    provenance: { producer: "alien", createdAt: "gestern", geheim: true } }, registry);
  const codes = errs.map(e => e.code);
  assert.ok(codes.includes("provenance.producer"));
  assert.ok(codes.includes("provenance.unknownKey"));
  assert.ok(codes.includes("provenance.required"));
  assert.ok(codes.includes("provenance.type"));
});

console.log(`\n${passed} Tests gruen.`);
