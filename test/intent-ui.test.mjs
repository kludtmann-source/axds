/** Intent-Verifikation, testbare Kerne (docs/intent-verifikation.md):
 *  Demo-Parser (deterministisch, ehrlich bei Nichtverstehen), Provenienz
 *  (Annahmen werden BERECHNET, nicht behauptet) und Readback (Saetze statt
 *  JSON). Alles ohne Browser - dieselben Module laufen im Studio. */
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { expand, validate } from "../src/expander/expand.mjs";
import { parseIntentDemo, DEMO_EXAMPLES } from "../src/intent/demo-parser.mjs";
import { annotateAssumptions, getAtSegs, mentionedIn } from "../src/intent/provenance.mjs";
import { readbackRows } from "../src/intent/readback.mjs";

const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
let passed = 0;
function test(name, fn) { fn(); passed++; console.log(`ok   ${name}`); }

/* ---------------- Demo-Parser ---------------- */

test("Demo-Parser: Kontakt-Intent -> gueltige Spec mit den genannten Feldern", () => {
  const spec = parseIntentDemo("Kontaktformular mit Name, E-Mail und Nachricht");
  assert.equal(validate(spec, registry).length, 0, "muss validieren");
  const labels = spec.children.map(c => c.slots.label);
  assert.ok(labels.includes("Name") && labels.includes("E-Mail-Adresse") && labels.includes("Nachricht"));
  assert.ok(expand(spec, registry).includes("<form ds-form"));
});

test("Demo-Parser: Login-Intent -> Passwortfeld, E-Mail Pflicht", () => {
  const spec = parseIntentDemo("Login mit E-Mail und Passwort");
  assert.equal(validate(spec, registry).length, 0);
  const pw = spec.children.find(c => c.attrs.inputType === "password");
  assert.ok(pw, "Passwortfeld vorhanden");
  const email = spec.children.find(c => c.attrs.name === "email");
  assert.equal(email.attrs.required, true);
});

test("Demo-Parser: Pflicht-Vokabular macht genannte Felder verpflichtend", () => {
  const ohne = parseIntentDemo("Formular mit Telefon");
  const mit = parseIntentDemo("Formular mit Telefon, alles Pflichtfelder");
  assert.notEqual(ohne, null);
  assert.ok(!ohne.children.find(c => c.attrs.name === "telefon").attrs.required);
  assert.equal(mit.children.find(c => c.attrs.name === "telefon").attrs.required, true);
});

test("Demo-Parser: Nichtverstehen ist null, nie Halluzination – und Beispiele existieren", () => {
  assert.equal(parseIntentDemo("backe mir einen apfelkuchen"), null);
  assert.equal(parseIntentDemo("   "), null);
  assert.ok(DEMO_EXAMPLES.length >= 3);
  for (const ex of DEMO_EXAMPLES) {
    const spec = parseIntentDemo(ex);
    assert.notEqual(spec, null, `Beispiel-Intent muss verstanden werden: "${ex}"`);
    assert.equal(validate(spec, registry).length, 0, `Beispiel-Intent muss validieren: "${ex}"`);
  }
});

test("Demo-Parser: deterministisch – gleicher Intent, byte-gleiche Spec", () => {
  const a = JSON.stringify(parseIntentDemo("Feedback mit Bewertung und Kommentar"));
  const b = JSON.stringify(parseIntentDemo("Feedback mit Bewertung und Kommentar"));
  assert.equal(a, b);
});

test("Demo-Parser: Einwilligungs-Checkbox rueckt ans Ende", () => {
  const spec = parseIntentDemo("Kontaktformular mit Datenschutz und Name");
  assert.equal(spec.children.at(-1).pattern, "checkbox");
});

/* ---------------- Provenienz ---------------- */

test("Provenienz: genannte Felder sind keine Annahme, ergaenzte schon", () => {
  const intent = "Kontaktformular mit Name, E-Mail und Nachricht";
  const spec = parseIntentDemo(intent);
  const asm = annotateAssumptions(intent, spec);
  const texts = asm.map(a => a.text).join(" | ");
  assert.ok(!texts.includes('Feld „Name"'), "Name war genannt");
  assert.ok(!texts.includes('Feld „E-Mail-Adresse"'), "E-Mail war genannt");
  assert.ok(texts.includes("Bestätigung") || texts.includes("verstanden") || asm.some(a => a.text.startsWith("Feld „Ich bin")), "die ergaenzte Einwilligung ist eine Annahme");
});

test("Provenienz: unbelegter Titel und Submit-Label sind Annahmen – belegte nicht", () => {
  // Generischer Intent: Titel "Ihre Angaben" und Submit "Absenden" kommen darin nicht vor.
  const intent = "Formular mit Name und E-Mail";
  const asm = annotateAssumptions(intent, parseIntentDemo(intent));
  assert.ok(asm.some(a => a.path.endsWith(".slots.title")));
  assert.ok(asm.some(a => a.path.endsWith(".slots.submitLabel")));
  // Gegenprobe: "Kontaktformular" BELEGT den Titel "Kontakt aufnehmen" – keine Annahme.
  const belegt = "Kontaktformular mit Name und E-Mail";
  const asm2 = annotateAssumptions(belegt, parseIntentDemo(belegt));
  assert.ok(!asm2.some(a => a.path.endsWith(".slots.title")), "belegter Titel ist keine Annahme");
});

test("Provenienz: required ist Annahme ohne Pflicht-Vokabular, Aussage mit", () => {
  const ohne = "Login mit E-Mail und Passwort";
  const mit = "Login mit E-Mail und Passwort, beides Pflicht";
  const asmOhne = annotateAssumptions(ohne, parseIntentDemo(ohne));
  const asmMit = annotateAssumptions(mit, parseIntentDemo(mit));
  assert.ok(asmOhne.some(a => a.path.endsWith(".attrs.required")));
  assert.ok(!asmMit.some(a => a.path.endsWith(".attrs.required")));
});

test("Provenienz: Pfad-Segmente zeigen auf echte Spec-Werte (touch = verify braucht das)", () => {
  const intent = "Login";
  const spec = parseIntentDemo(intent);
  for (const a of annotateAssumptions(intent, spec)) {
    assert.notEqual(getAtSegs(spec, a.segs), undefined, `Pfad zeigt ins Leere: ${a.path}`);
  }
});

test("Provenienz: Annotator ist produzenten-agnostisch (laeuft ueber Fremd-Specs)", () => {
  const fremd = JSON.parse(readFileSync("specs/examples/kontakt.json", "utf8"));
  const asm = annotateAssumptions("Kontaktformular mit Name", fremd);
  assert.ok(asm.length > 0, "auch eine nicht vom Parser erzeugte Spec bekommt Annahmen");
  assert.ok(asm.some(a => a.text.includes("E-Mail") || a.path.includes("children")));
});

test("Provenienz: mentionedIn normalisiert Bindestriche (E-Mail vs email)", () => {
  assert.equal(mentionedIn("formular mit email", "E-Mail-Adresse"), true);
  assert.equal(mentionedIn("formular mit telefon", "E-Mail-Adresse"), false);
});

test("Regression: Substring-Falsch-Positive – 'Passwort' triggert kein Feld 'Ort'", () => {
  const spec = parseIntentDemo("Login mit E-Mail und Passwort");
  assert.ok(!spec.children.some(c => c.pattern === "combobox"), "kein Ort-Feld aus 'Passwort'");
  assert.ok(!spec.children.some(c => c.attrs.name === "ort"));
  // ... und der Annotator faellt auf dasselbe nicht herein:
  assert.equal(mentionedIn("login mit passwort", "Ort"), false);
  // Wortanfang bleibt erlaubt: "Ortsangabe" nennt "Ort".
  assert.equal(mentionedIn("formular mit ortsangabe", "Ort"), true);
});

/* ---------------- Readback ---------------- */

test("Readback: eine Zeile pro Knoten, Saetze statt JSON, Pflicht als Flag", () => {
  const intent = "Kontaktformular mit Name, E-Mail und Nachricht";
  const spec = parseIntentDemo(intent);
  const rows = readbackRows(spec, registry);
  const count = (function c(n) { return 1 + (n.children ?? []).reduce((s, k) => s + c(k), 0); })(spec);
  assert.equal(rows.length, count);
  assert.match(rows[0].text, /^Formular „Kontakt aufnehmen"/);
  const email = rows.find(r => r.text.includes("E-Mail-Adresse"));
  assert.match(email.text, /Eingabefeld/);
  assert.ok(email.flags.includes("Pflicht"));
  assert.ok(!JSON.stringify(rows).includes("{\\\""), "kein JSON im Readback");
});

test("Readback: Combobox traegt das Carve-out-Flag, Optionen werden angezeigt", () => {
  const spec = parseIntentDemo("Formular mit Ort");
  const rows = readbackRows(spec, registry);
  const combo = rows.find(r => r.flags.includes("Carve-out"));
  assert.ok(combo, "Carve-out-Flag vorhanden");
  assert.match(combo.text, /Berlin/);
});

test("Readback: unbekanntere Patterns fallen auf den Registry-Beschreibungssatz zurueck", () => {
  const rows = readbackRows({ pattern: "prose", slots: { text: "Hallo" } }, registry);
  assert.equal(rows.length, 1);
  assert.ok(rows[0].text.length > 0);
});

console.log(`\n${passed} Intent-UI-Tests gruen.`);
