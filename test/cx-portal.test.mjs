/** CX-Portal-Tests: dist/cx-portal.html ist die Sandbox, die der Vertrag
 *  (dist/cx-labs.html) verspricht - ein fiktives Kundenportal, in dem die
 *  Reibung aus echten Aufgaben entsteht. Das Artefakt in <main> ist
 *  byte-genau Expander-Output; der Monitor ist das eingeklappte
 *  Beobachtungsfenster; Fall A/B und die Gegenprobe laufen im echten DOM.
 *  Zeit laeuft nur injiziert (__cxDemo.tick), nie ueber echte Timer. */
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { expand } from "../src/expander/expand.mjs";

if (!existsSync("node_modules/jsdom") || !existsSync("node_modules/axe-core")) {
  console.log("cx-portal.test uebersprungen (jsdom/axe-core fehlen – npm install).");
  process.exit(0);
}
const { JSDOM } = await import("jsdom");
const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve("axe-core"), "utf8");

let passed = 0;
async function test(name, fn) { await fn(); passed++; console.log(`ok   ${name}`); }

const html = readFileSync("dist/cx-portal.html", "utf8");
const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));

/* Jede boot()-Instanz wird registriert und am Ende geschlossen - die Demo
   startet ein setInterval, das den Node-Prozess sonst am Leben hielte. */
const doms = [];
function boot() {
  const dom = new JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true, url: "https://axds.test/cx-portal.html" });
  doms.push(dom);
  return dom;
}
const tick = () => new Promise(r => setTimeout(r, 30));
/* Hash-Navigation ist in jsdom asynchron und unter Last langsamer als ein
   fester Tick - auf die Bedingung warten statt auf die Uhr. */
async function waitFor(fn, label, tries = 50) {
  for (let i = 0; i < tries; i++) {
    if (fn()) return;
    await tick();
  }
  throw new Error(`waitFor: ${label} nicht eingetreten`);
}

function navClick(doc, href) {
  [...doc.querySelectorAll('a[href^="#"]')].find(a => a.getAttribute("href") === href).click();
}
function submit(doc, dom, ibanValue) {
  doc.querySelector('input[name="iban"]').value = ibanValue;
  doc.querySelector("form[ds-form]").dispatchEvent(
    new dom.window.Event("submit", { bubbles: true, cancelable: true }),
  );
}
function rowStates(doc) {
  return Object.fromEntries(
    [...doc.querySelectorAll(".cx-row")].map(r => [r.getAttribute("data-detector"), r.getAttribute("data-state")]),
  );
}

/* ---- Statik & Fidelity ---- */

await test("CX-Portal: genau ein ausfuehrbares Skript, self-contained", async () => {
  const dom = new JSDOM(html, { runScripts: "outside-only", pretendToBeVisual: true });
  const doc = dom.window.document;
  const scripts = [...doc.querySelectorAll("script")];
  assert.equal(scripts.filter(s => s.type === "application/json").length, 1);
  assert.equal(scripts.filter(s => s.type !== "application/json").length, 1, "genau ein ausfuehrbares Skript");
  assert.equal(doc.querySelectorAll("[onclick], [onload]").length, 0);
  assert.ok(!/https?:\/\/[^"']*\.(css|js)\b/.test(html), "keine externen Styles/Skripte");
  const refs = [...doc.querySelectorAll("link[href], img[src], iframe[src]")]
    .filter(el => !(el.matches('link[rel="icon"]') && el.getAttribute("href").startsWith("data:")));
  assert.equal(refs.length, 0, "kein externer Request");
});

await test("CX-Portal: <main> ist byte-genau Expander-Output der Spec", async () => {
  const spec = JSON.parse(readFileSync("specs/cx-portal.json", "utf8"));
  const main = html.split("<main>\n")[1].split("\n</main>")[0];
  assert.equal(main, expand(spec, registry));
});

await test("CX-Portal: Portal-Chrome - Nav, Fusszeile mit Vertrags-Link, kein CX-Vokabular im Artefakt", async () => {
  const dom = new JSDOM(html, { runScripts: "outside-only", pretendToBeVisual: true });
  const doc = dom.window.document;
  const nav = [...doc.querySelectorAll(".masthead nav a")].map(a => a.getAttribute("href"));
  assert.deepEqual(nav, ["#uebersicht", "#vertraege", "#erstattung", "#hilfe"]);
  assert.ok(doc.querySelector('.demo-note a[href="./cx-labs.html"]'), "Fusszeile verlinkt den Vertrag");
  // Das Portal erklaert sich nicht selbst: kein Detektor-/Spec-Vokabular im Artefakt.
  const mainText = doc.querySelector("main").textContent;
  for (const wort of ["Detektor", "Spec", "CX", "Monitor", "Persona"]) {
    assert.ok(!mainText.includes(wort), `Artefakt spricht nicht ueber "${wort}"`);
  }
});

await test("CX-Portal: Monitor eingeklappt, ausserhalb <main>, zeigt die echten Spec-Quelldateien", async () => {
  const dom = new JSDOM(html, { runScripts: "outside-only", pretendToBeVisual: true });
  const doc = dom.window.document;
  const monitor = doc.querySelector("body > .cx-monitor");
  assert.ok(monitor, "Monitor als Instrumentierung neben <main>");
  assert.equal(monitor.getAttribute("data-open"), "false", "Beobachtungsfenster startet eingeklappt");
  assert.ok(!doc.querySelector("main .cx-monitor"));
  assert.ok(!doc.querySelector("main template"));
  for (const id of ["cx-tpl-fall-a", "cx-tpl-fall-b", "cx-tpl-fall-b-dismiss"]) {
    assert.ok(doc.getElementById(id), `Template ${id} vorhanden`);
    assert.ok(!doc.getElementById(id).innerHTML.includes(' id="'), "Fragment ohne id-Attribute");
  }
  const pres = [...doc.querySelectorAll(".cx-row .cx-spec code")].map(c => c.textContent);
  assert.equal(pres[0], readFileSync("specs/cx-demo/fall-a-hint.json", "utf8").trim());
  assert.equal(pres[1], readFileSync("specs/cx-demo/fall-b-orientierung.json", "utf8").trim());
  assert.equal(pres[2], readFileSync("specs/cx-demo/fall-b-orientierung.json", "utf8").trim());
  assert.equal(doc.querySelectorAll(".cx-row .cx-nng").length, 3, "NN/g-Prosa pro Detektor");
  assert.match(html, /@media \(prefers-reduced-motion: reduce\)/);
});

/* ---- Boot ---- */

await test("CX-Portal: Boot - Uebersicht aktiv, Fehlerzustand neutralisiert, Monitor zu", async () => {
  const dom = boot(); const doc = dom.window.document; await tick();
  assert.equal(doc.getElementById("uebersicht").hidden, false);
  for (const area of ["vertraege", "erstattung", "hilfe"]) {
    assert.equal(doc.getElementById(area).hidden, true, `${area} startet verborgen`);
  }
  assert.equal(doc.querySelector('.masthead nav a[href="#uebersicht"]').getAttribute("aria-current"), "true");
  const err = doc.querySelector("p[ds-error]");
  const input = doc.querySelector('input[name="iban"]');
  assert.equal(err.hidden, true);
  assert.ok(!input.hasAttribute("aria-invalid"));
  assert.ok(!(input.getAttribute("aria-describedby") ?? "").includes("-err"));
  assert.equal(doc.querySelector(".cx-monitor").getAttribute("data-open"), "false");
});

await test("CX-Portal: Toggle oeffnet und schliesst das Beobachtungsfenster", async () => {
  const dom = boot(); const doc = dom.window.document; await tick();
  const toggle = doc.querySelector(".cx-toggle");
  toggle.click();
  assert.equal(doc.querySelector(".cx-monitor").getAttribute("data-open"), "true");
  assert.equal(toggle.getAttribute("aria-expanded"), "true");
  toggle.click();
  assert.equal(doc.querySelector(".cx-monitor").getAttribute("data-open"), "false");
});

/* ---- Fall A: Error-Loop -> Hilfe inline ---- */

await test("CX-Portal Fall A: zweiter identischer Fehler bringt die Inline-Hilfe", async () => {
  const dom = boot(); const doc = dom.window.document; await tick();
  navClick(doc, "#erstattung");
  await waitFor(() => !doc.getElementById("erstattung").hidden, "Bereich Erstattung aktiv");

  const err = doc.querySelector("p[ds-error]");
  const input = doc.querySelector('input[name="iban"]');
  submit(doc, dom, "DE00 FALSCH"); await tick();
  assert.equal(err.hidden, false, "erster Fehler: normale Fehlermeldung");
  assert.equal(input.getAttribute("aria-invalid"), "true");
  assert.equal(rowStates(doc)["error-loop"], "signal");
  assert.equal(doc.querySelectorAll("[data-cx-intervention]").length, 0, "ein Fehler ist keine Reibung");

  submit(doc, dom, "DE11 AUCH FALSCH"); await tick();
  const hint = doc.querySelector('[ds-alert="info"][data-cx-intervention="fall-a"]');
  assert.ok(hint, "Inline-Hilfe erschienen");
  assert.equal(hint.getAttribute("role"), "status", "hoefliche AT-Info");
  assert.ok(hint.previousElementSibling.querySelector('input[name="iban"]'), "direkt nach dem IBAN-Feld");
  assert.deepEqual(rowStates(doc), { "error-loop": "ausgeloest", "pogo": "stumm", "dwell": "stumm" });
  assert.ok(doc.querySelector(".cx-monitor").hasAttribute("data-fired"), "eingeklappte Leiste signalisiert");
  assert.notEqual(doc.querySelector(".cx-status").textContent, "", "Statuszeile angekuendigt");
  assert.match(doc.querySelector('[data-detector="error-loop"] [data-role="reason"]').textContent, /2× derselbe Fehler/);
  const ids = [...doc.querySelectorAll("[id]")].map(el => el.id);
  assert.equal(ids.length, new Set(ids).size, "keine doppelten IDs im Dokument");

  submit(doc, dom, "DE89 3704 0044 0532 0130 00"); await tick();
  assert.equal(doc.querySelectorAll('[data-cx-intervention="fall-a"]').length, 0, "Hilfe verschwindet mit dem Fehler");
  assert.equal(err.hidden, true);

  for (const href of ["#hilfe", "#erstattung", "#hilfe", "#erstattung"]) { navClick(doc, href); await tick(); }
  assert.equal(doc.querySelectorAll('[data-cx-intervention="fall-b"]').length, 0, "hoechstens eine Intervention pro Session");
});

/* ---- Fall B: Pogo -> Aside ---- */

await test("CX-Portal Fall B (Pogo): Bereichswechsel ohne Feldkontakt bringen das Aside", async () => {
  const dom = boot(); const doc = dom.window.document; await tick();
  for (const href of ["#vertraege", "#uebersicht", "#vertraege", "#uebersicht"]) {
    navClick(doc, href);
    await waitFor(() => !doc.getElementById(href.slice(1)).hidden, `Bereich ${href} aktiv`);
  }
  await waitFor(() => doc.querySelector('[ds-aside][data-cx-intervention="fall-b"]'), "Aside erschienen");
  const aside = doc.querySelector('[ds-aside][data-cx-intervention="fall-b"]');
  assert.ok(aside, "Orientierungs-Panel erschienen");
  assert.equal(aside.getAttribute("role"), "note");
  assert.equal(aside.closest("section").id, "uebersicht", "im aktiven Bereich");
  const dismiss = doc.querySelector("[data-cx-dismiss]");
  assert.ok(dismiss, "Dismiss-Kontrolle vorhanden");
  assert.deepEqual(rowStates(doc), { "error-loop": "stumm", "pogo": "ausgeloest", "dwell": "stumm" });

  dismiss.querySelector("button").click(); await tick();
  assert.equal(doc.querySelectorAll("[data-cx-intervention]").length, 0, "ein Klick schliesst");
  for (const href of ["#vertraege", "#uebersicht", "#vertraege", "#uebersicht"]) { navClick(doc, href); await tick(); }
  assert.equal(doc.querySelectorAll("[data-cx-intervention]").length, 0, "kommt in dieser Session nicht wieder");
});

/* ---- Fall B: Dwell -> Aside (Zeit injiziert) ---- */

await test("CX-Portal Fall B (Dwell): Verweilen ohne Feldfokus bringt das Aside", async () => {
  const dom = boot(); const doc = dom.window.document; await tick();
  dom.window.__cxDemo.tick(Date.now() + 21000); await tick();
  assert.ok(doc.querySelector('[ds-aside][data-cx-intervention="fall-b"]'));
  assert.deepEqual(rowStates(doc), { "error-loop": "stumm", "pogo": "stumm", "dwell": "ausgeloest" });
});

/* ---- Gegenprobe ---- */

await test("CX-Portal Gegenprobe: wer nicht feststeckt, sieht nichts", async () => {
  const dom = boot(); const doc = dom.window.document; await tick();
  navClick(doc, "#erstattung");
  await waitFor(() => !doc.getElementById("erstattung").hidden, "Bereich Erstattung aktiv");
  const iban = doc.querySelector('input[name="iban"]');
  iban.dispatchEvent(new dom.window.Event("focusin", { bubbles: true }));
  submit(doc, dom, "DE89 3704 0044 0532 0130 00"); await tick();
  navClick(doc, "#uebersicht"); await tick();
  assert.equal(doc.querySelectorAll("[data-cx-intervention]").length, 0);
  assert.deepEqual(rowStates(doc), { "error-loop": "beobachtet", "pogo": "beobachtet", "dwell": "beobachtet" });
  assert.ok(!doc.querySelector(".cx-monitor").hasAttribute("data-fired"));
});

/* ---- Artefakt-Reinheit ---- */

await test("CX-Portal: das Artefakt bleibt auch nach Interventionen klassenfrei", async () => {
  const dom = boot(); const doc = dom.window.document; await tick();
  navClick(doc, "#erstattung"); await tick();
  submit(doc, dom, "DE00 FALSCH"); await tick();
  submit(doc, dom, "DE11 AUCH FALSCH"); await tick();
  assert.equal(doc.querySelectorAll("main [class]").length, 0, "keine Klassen in <main>");
  const inserted = doc.querySelector("[data-cx-intervention]");
  for (const attr of inserted.getAttributeNames()) {
    assert.ok(attr.startsWith("ds-") || attr.startsWith("data-cx-") || attr === "role",
      `eingefuegtes Fragment traegt nur ds-*/data-cx-*/role, nicht "${attr}"`);
  }
});

/* ---- axe ---- */

await test("CX-Portal: axe-core sauber (nach Boot und nach Fall A)", async () => {
  const dom = boot(); const doc = dom.window.document; await tick();
  navClick(doc, "#erstattung"); await tick();
  submit(doc, dom, "DE00 FALSCH"); await tick();
  submit(doc, dom, "DE11 AUCH FALSCH"); await tick();
  dom.window.eval(axeSource);
  const results = await dom.window.axe.run(doc.documentElement, {
    rules: { "color-contrast": { enabled: false } },
  });
  for (const v of results.violations) console.error(`  - [${v.id}] ${v.impact}: ${v.help}`);
  assert.equal(results.violations.length, 0);
});

for (const dom of doms) dom.window.close();
console.log(`\n${passed} CX-Portal-Tests gruen.`);
