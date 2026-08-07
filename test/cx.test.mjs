/** CX-Kern: Ereignis-Strom + reine Detektoren.
 *  Privacy als Formateigenschaft (kein value-Feld ueberlebt record()),
 *  Determinismus (gleicher Strom + Config + Zeit => gleiches Ergebnis),
 *  und die Vertragsregeln: ein Fehler ist keine Reibung, Feldkontakt
 *  resettet Pogo/Dwell, hoechstens eine Intervention pro Session. */
import assert from "node:assert/strict";
import { createRecorder } from "../src/cx/recorder.mjs";
import {
  DEFAULT_CONFIG, detectErrorLoop, detectPogo, detectDwell, evaluate, sessionAllows,
} from "../src/cx/detectors.mjs";

let passed = 0;
function test(name, fn) { fn(); passed++; console.log(`ok   ${name}`); }

/* ---- Recorder ---- */

test("Recorder: Ereignisse tragen t + type + gewhitelistete Felder", () => {
  let t = 1000;
  const r = createRecorder(() => t++);
  r.record("session-start");
  r.record("field-error", { field: "iban", code: "iban.format" });
  assert.deepEqual(r.events, [
    { t: 1000, type: "session-start" },
    { t: 1001, type: "field-error", field: "iban", code: "iban.format" },
  ]);
});

test("Recorder: value wird strukturell verworfen (Privacy als Formateigenschaft)", () => {
  const r = createRecorder(() => 0);
  const e = r.record("input", { field: "iban", len: 5, value: "GEHEIM", extra: "auch weg" });
  assert.deepEqual(e, { t: 0, type: "input", field: "iban", len: 5 });
  assert.ok(!JSON.stringify(r.events).includes("GEHEIM"));
});

test("Recorder: unbekannter Ereignistyp wirft", () => {
  const r = createRecorder();
  assert.throws(() => r.record("keylogger", { value: "x" }), /Unbekannter Ereignistyp/);
});

test("Recorder: onEvent wird pro record aufgerufen", () => {
  const r = createRecorder(() => 0);
  const seen = [];
  r.onEvent(e => seen.push(e.type));
  r.record("session-start");
  r.record("submit", { form: "erstattung" });
  assert.deepEqual(seen, ["session-start", "submit"]);
});

/* ---- Error-Loop ---- */

function err(t, field = "iban", code = "iban.format") {
  return { t, type: "field-error", field, code };
}

test("Error-Loop: ein einzelner Fehler ist keine Reibung (signal, nicht ausgeloest)", () => {
  const r = detectErrorLoop([err(1)], DEFAULT_CONFIG.errorLoop);
  assert.equal(r.state, "signal");
  assert.deepEqual(r.evidence, { field: "iban", code: "iban.format", count: 1, needed: 2 });
});

test("Error-Loop: der zweite identische Fehler feuert", () => {
  const r = detectErrorLoop([err(1), err(2)], DEFAULT_CONFIG.errorLoop);
  assert.equal(r.state, "ausgeloest");
  assert.equal(r.evidence.count, 2);
});

test("Error-Loop: verschiedene Codes zaehlen nicht zusammen", () => {
  const r = detectErrorLoop([err(1, "iban", "iban.format"), err(2, "iban", "iban.leer")]);
  assert.equal(r.state, "signal");
});

test("Error-Loop: field-valid setzt die Serie zurueck", () => {
  const events = [err(1), { t: 2, type: "field-valid", field: "iban" }, err(3)];
  const r = detectErrorLoop(events, DEFAULT_CONFIG.errorLoop);
  assert.equal(r.state, "signal");
  assert.equal(r.evidence.count, 1);
});

/* ---- Pogo ---- */

function sw(t, area = "hilfe") {
  return { t, type: "area-switch", area };
}

test("Pogo: 4 Wechsel im Fenster feuern", () => {
  const r = detectPogo([sw(0), sw(1000), sw(2000), sw(3000)], DEFAULT_CONFIG.pogo);
  assert.equal(r.state, "ausgeloest");
  assert.equal(r.evidence.switches, 4);
});

test("Pogo: Feldkontakt setzt den Zaehler zurueck", () => {
  const events = [sw(0), sw(1000), { t: 1500, type: "field-focus", field: "name" }, sw(2000), sw(3000)];
  const r = detectPogo(events, DEFAULT_CONFIG.pogo);
  assert.equal(r.state, "signal");
  assert.equal(r.evidence.switches, 2);
});

test("Pogo: Wechsel ausserhalb des Zeitfensters zaehlen nicht", () => {
  const w = DEFAULT_CONFIG.pogo.windowMs;
  const r = detectPogo([sw(0), sw(w + 1000), sw(w + 2000), sw(w + 3000)], DEFAULT_CONFIG.pogo);
  assert.equal(r.state, "signal");
  assert.equal(r.evidence.switches, 3);
});

/* ---- Dwell ---- */

test("Dwell: Schwelle ueberschritten ohne Feldfokus feuert (Zeit injiziert)", () => {
  const events = [{ t: 0, type: "session-start" }];
  const r = detectDwell(events, DEFAULT_CONFIG.dwell, 20000);
  assert.equal(r.state, "ausgeloest");
  assert.deepEqual(r.evidence, { elapsedMs: 20000, needed: 20000 });
});

test("Dwell: wer je ein Feld fokussiert hat, ist angekommen - Detektor still", () => {
  const events = [{ t: 0, type: "session-start" }, { t: 1, type: "field-focus", field: "name" }];
  const r = detectDwell(events, DEFAULT_CONFIG.dwell, 999999);
  assert.equal(r.state, "beobachtet");
});

test("Dwell: halbe Schwelle zeigt signal", () => {
  const events = [{ t: 0, type: "session-start" }];
  assert.equal(detectDwell(events, DEFAULT_CONFIG.dwell, 10000).state, "signal");
  assert.equal(detectDwell(events, DEFAULT_CONFIG.dwell, 3000).state, "beobachtet");
});

/* ---- evaluate + Session-Regel ---- */

test("evaluate: error-loop schlaegt pogo (enger Anker vor diffus)", () => {
  const events = [
    { t: 0, type: "session-start" },
    sw(1), sw(2), sw(3), sw(4),
    err(5), err(6),
  ];
  const { finding } = evaluate(events, DEFAULT_CONFIG, 7);
  assert.equal(finding.detector, "error-loop");
  assert.equal(finding.kind, "fall-a");
  assert.equal(finding.anchor, "iban");
});

test("evaluate: pogo liefert fall-b mit Begruendung", () => {
  const events = [{ t: 0, type: "session-start" }, sw(1), sw(2), sw(3), sw(4)];
  const { finding } = evaluate(events, DEFAULT_CONFIG, 5);
  assert.equal(finding.kind, "fall-b");
  assert.match(finding.reason, /4 Bereichswechsel/);
});

test("evaluate: nach einer Intervention nie wieder ein Finding (Session verbraucht)", () => {
  const events = [
    { t: 0, type: "session-start" },
    err(1), err(2),
    { t: 3, type: "intervention", kind: "fall-a", detector: "error-loop" },
    err(4), err(5), sw(6), sw(7), sw(8), sw(9),
  ];
  assert.equal(sessionAllows(events), false);
  const { rows, finding } = evaluate(events, DEFAULT_CONFIG, 10);
  assert.equal(finding, null);
  assert.equal(rows.errorLoop.state, "ausgeloest");
});

test("evaluate: Determinismus - gleicher Strom, gleiche Config, gleiche Zeit", () => {
  const events = [{ t: 0, type: "session-start" }, sw(1), err(2), sw(3), err(4)];
  assert.deepEqual(evaluate(events, DEFAULT_CONFIG, 5000), evaluate(events, DEFAULT_CONFIG, 5000));
});

test("evaluate: leerer Strom - alles beobachtet, kein Finding", () => {
  const { rows, finding } = evaluate([], DEFAULT_CONFIG, 0);
  assert.equal(finding, null);
  assert.equal(rows.errorLoop.state, "beobachtet");
  assert.equal(rows.pogo.state, "beobachtet");
  assert.equal(rows.dwell.state, "beobachtet");
});

console.log(`\n${passed} CX-Tests gruen.`);
