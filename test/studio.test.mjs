/** Studio-Tests (jsdom): Splitscreen Code + Liveview auf plain-HTML-Markup.
 *  Das (+)-Angebot IST die Governance, das Markup ist frei von Klassen und
 *  Wrapper-Elementen, Fehler zeigen statt rendern. Der Editor laeuft in jsdom
 *  ueber den Textarea-Fallback (Monaco-CDN wird dort nicht geladen).
 *  Laeuft nur mit installierten devDependencies (jsdom) – wie die Gates. */
import { readFileSync, existsSync } from "node:fs";
import assert from "node:assert/strict";

if (!existsSync("node_modules/jsdom")) {
  console.log("studio.test uebersprungen (jsdom fehlt – npm install).");
  process.exit(0);
}
const { JSDOM } = await import("jsdom");

let passed = 0;
async function test(name, fn) { await fn(); passed++; console.log(`ok   ${name}`); }

const html = readFileSync("dist/studio.html", "utf8");
function boot() {
  // Echte URL statt about:blank: jsdom gibt localStorage nur fuer nicht-opake
  // Origins frei (Token-Overrides persistieren dort). Jede boot()-Instanz hat
  // ihren eigenen Speicher - Tests bleiben isoliert.
  const dom = new JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true, url: "https://axds.test/studio.html" });
  return dom.window.document;
}
const tick = () => new Promise(r => setTimeout(r, 30));

await test("Studio: Liveview rendert plain semantisches HTML – keine Wrapper, keine Klassen", async () => {
  const d = boot(); await tick();
  assert.ok(d.querySelector("#canvas form[ds-form]"), "form ist natives <form ds-form>");
  assert.ok(d.querySelector("#canvas [ds-text-field] > label"), "Label ohne Klasse, per Struktur");
  assert.ok(d.querySelector('#canvas button[ds-button="primary"]'), "Submit ist nativer Button mit ds-Attribut");
  assert.ok(!d.querySelector("#canvas ax-form"), "keine ax-Wrapper mehr");
  const markupEls = d.querySelectorAll("#canvas [class]");
  const nonChrome = [...markupEls].filter(el => !el.className.startsWith("ax-plus"));
  assert.equal(nonChrome.length, 0, "kanonisches Markup traegt keine Klassen");
  assert.match(d.getElementById("status").textContent, /gültig/);
});

await test("Studio: nur zwei Flaechen – Code-Panel und Liveview, kein rechtes Werkzeug-Panel", async () => {
  const d = boot(); await tick();
  assert.ok(d.getElementById("code-panel"));
  assert.ok(d.getElementById("canvas"));
  assert.equal(d.getElementById("panel-props"), null);
  assert.equal(d.getElementById("panel-sparring"), null);
  assert.equal(d.getElementById("tab-props"), null);
});

await test("Studio: (+)-Drop-ins omnipraesent, Palette-Angebot IST die Governance", async () => {
  const d = boot(); await tick();
  // Omnipraesent heisst: VOR jedem Kind und danach – also Kinderzahl + 1 pro Container.
  const kinder = JSON.parse(d.getElementById("spec-ta").value).children.length;
  const plus = [...d.querySelectorAll(".ax-plus")];
  assert.equal(plus.length, kinder + 1, "eine Einfuegestelle je Position, keine ausgelassen");
  assert.ok(plus.every(b => /an Position \d+/.test(b.getAttribute("aria-label"))));
  [...d.querySelectorAll(".ax-plus")].find(b => b.getAttribute("aria-label").includes("form")).click();
  const cards = [...d.querySelectorAll(".pal-card")].map(c => c.dataset.pattern);
  assert.ok(cards.includes("select") && cards.includes("radio-group"));
  assert.ok(!cards.includes("button"), "form darf keinen freien Button anbieten");
  assert.ok(!cards.includes("form"));
});

await test("Studio: Palette-Karten tragen IntelliSense (nativ-Badge, Carve-out-Warnung, Garantien)", async () => {
  const d = boot(); await tick();
  [...d.querySelectorAll(".ax-plus")].find(b => b.getAttribute("aria-label").includes("form")).click();
  const combo = [...d.querySelectorAll(".pal-card")].find(c => c.dataset.pattern === "combobox");
  assert.match(combo.textContent, /ARIA-CARVE-OUT/);
  const tf = [...d.querySelectorAll(".pal-card")].find(c => c.dataset.pattern === "text-field");
  assert.match(tf.textContent, /nativ: input/);
  assert.match(tf.textContent, /Erzwingt:/);
});

await test("Studio: Einfuegen erzeugt vertragskonforme Sample-Spec, Editor synct", async () => {
  const d = boot(); await tick();
  [...d.querySelectorAll(".ax-plus")].find(b => b.getAttribute("aria-label").includes("form")).click();
  [...d.querySelectorAll(".pal-card")].find(c => c.dataset.pattern === "radio-group").click();
  await tick();
  assert.ok(d.querySelector("#canvas [ds-radio-group]"), "eingefuegt und gerendert => war valide");
  assert.match(d.getElementById("spec-ta").value, /"pattern": "radio-group"/);
  assert.match(d.getElementById("status").textContent, /gültig/);
});

await test("Studio: Markup-Tab zeigt das plain-HTML als Designerschnittstelle", async () => {
  const d = boot(); await tick();
  d.getElementById("ctab-markup").click();
  const shown = d.getElementById("spec-ta").value;
  assert.match(shown, /<form ds-form name="kontakt"/);
  assert.match(shown, /<button ds-button="primary" type="submit">/);
  assert.ok(!shown.includes("class="), "kein Klassen-Overhead im kanonischen Markup");
  assert.ok(d.getElementById("spec-ta").readOnly, "Markup ist read-only");
  d.getElementById("ctab-spec").click();
  assert.match(d.getElementById("spec-ta").value, /"pattern": "form"/);
  assert.ok(!d.getElementById("spec-ta").readOnly);
});

await test("Studio: ungueltige Spec -> Fehlerpanel + Liveview friert auf letztem gueltigen Stand ein", async () => {
  const d = boot(); await tick();
  d.getElementById("spec-ta").value = JSON.stringify({ pattern: "text-field", attrs: { name: "iban nr" }, slots: {} });
  d.getElementById("btn-apply-spec").click();
  await tick();
  assert.ok(d.getElementById("error-panel").hasAttribute("data-active"));
  assert.match(d.getElementById("error-list").textContent, /slot\.required/);
  assert.match(d.getElementById("error-list").textContent, /text-field\.name\.identifier/);
  assert.ok(d.getElementById("stale-note").hasAttribute("data-active"));
  assert.ok(d.querySelector("#canvas form[ds-form]"), "letzter gueltiger Stand bleibt sichtbar");
});

await test("Studio: Klick auf Liveview-Element selektiert (Sprung zur Spec-Zeile im Monaco-Pfad)", async () => {
  const d = boot(); await tick();
  const tf = d.querySelector("#canvas [ds-text-field][data-ax-path]");
  tf.click();
  await tick();
  assert.ok(tf.hasAttribute("data-ax-selected"));
  assert.equal(d.getElementById("ctab-spec").getAttribute("aria-selected"), "true");
});

await test("Studio: startet mit einem generischen Fall, nicht mit einer Fachdomaene", async () => {
  const d = boot(); await tick();
  assert.match(d.getElementById("spec-ta").value, /"name": "kontakt"/);
  assert.ok(!d.getElementById("spec-ta").value.includes("schaden"), "Startspec ist nicht der Fachfall");
});

await test("Studio: Beispiel-Auswahl bietet mehrere Faelle, jeder laedt und rendert", async () => {
  const d = boot(); await tick();
  d.getElementById("btn-example").click();
  const cards = [...d.querySelectorAll(".ex-card")];
  assert.ok(cards.length >= 5, `zu wenige Beispiele (${cards.length})`);
  const ids = cards.map(c => c.dataset.example);
  assert.ok(ids.includes("kontakt") && ids.includes("inhaltsseite") && ids.includes("schaden-melden"));
  for (const c of cards) assert.match(c.textContent, /Patterns: /);

  // Die Inhaltsseite laedt und rendert die Seiten-Patterns – nicht nur Formulare.
  cards.find(c => c.dataset.example === "inhaltsseite").click();
  await tick();
  assert.ok(d.querySelector("#canvas [ds-page]"), "Inhaltsseite gerendert");
  assert.ok(d.querySelector("#canvas [ds-hero] h1"), "Hero mit h1");
  assert.ok(d.querySelector("#canvas section[ds-section][aria-labelledby]"), "Abschnitt als benannte Region");
  assert.match(d.getElementById("status").textContent, /gültig/);
});

await test("Studio: Beispiel-Katalog und Registry decken sich", async () => {
  const d = boot(); await tick();
  const registry = JSON.parse(d.getElementById("registry-data").textContent);
  const examples = JSON.parse(d.getElementById("examples-data").textContent);
  const collect = node => [node.pattern, ...(node.children ?? []).flatMap(collect)];
  for (const ex of examples) {
    for (const p of collect(ex.spec)) {
      assert.ok(registry.patterns[p], `Beispiel "${ex.id}" benutzt unbekanntes Pattern "${p}"`);
    }
  }
});

/* ---- Intent-Verifikation (docs/intent-verifikation.md) ---- */

await test("Intent: Demo-Parser -> Readback + Annahmen, Exporte gesperrt, Vorschau laeuft", async () => {
  const d = boot(); await tick();
  d.getElementById("intent-input").value = "Login mit E-Mail und Passwort";
  d.getElementById("btn-intent").click();
  await tick();
  assert.ok(!d.getElementById("verify-panel").hidden, "Verifikationspanel sichtbar");
  assert.ok(d.querySelectorAll(".rb-row").length >= 3, "Readback-Zeilen vorhanden");
  const texts = [...d.querySelectorAll(".rb-row")].map(r => r.textContent).join(" | ");
  assert.match(texts, /Eingabefeld „E-Mail-Adresse"/, "Saetze statt JSON");
  assert.ok(!texts.includes("{"), "kein JSON im Readback");
  assert.ok(d.querySelectorAll(".as-row").length >= 2, "Annahmen vorhanden");
  assert.equal(d.getElementById("btn-export-spec").disabled, true, "Export gesperrt");
  assert.equal(d.getElementById("btn-export-pen").disabled, true);
  assert.ok(d.querySelector("#canvas input[type=password]"), "Vorschau rendert TROTZ Gate");
  assert.match(d.getElementById("intent-mode").textContent, /Demo-Parser/, "Produzent ehrlich gelabelt");
});

await test("Intent: alle Annahmen quittiert -> Exporte frei", async () => {
  const d = boot(); await tick();
  d.getElementById("intent-input").value = "Login mit E-Mail und Passwort";
  d.getElementById("btn-intent").click();
  await tick();
  for (const cb of d.querySelectorAll(".as-row input")) if (!cb.checked) cb.click();
  await tick();
  assert.equal(d.getElementById("btn-export-spec").disabled, false);
  assert.match(d.getElementById("gate-note").textContent, /Exporte frei/);
});

await test("Intent: touch = verify – manuelles Editieren eines Pfads quittiert dessen Annahme", async () => {
  const d = boot(); await tick();
  d.getElementById("intent-input").value = "Login mit E-Mail und Passwort";
  d.getElementById("btn-intent").click();
  await tick();
  const titleCb = () => [...d.querySelectorAll(".as-row input")].find(c => c.dataset.asPath === "$.slots.title");
  assert.ok(titleCb(), "Titel ist eine Annahme");
  assert.equal(titleCb().checked, false);
  const spec = JSON.parse(d.getElementById("spec-ta").value);
  spec.slots.title = "Mein Konto";
  d.getElementById("spec-ta").value = JSON.stringify(spec, null, 2);
  d.getElementById("btn-apply-spec").click();
  await tick();
  assert.equal(titleCb().checked, true, "Wer aendert, hat gesehen – Annahme quittiert");
});

await test("Intent: Nichtverstehen zeigt Beispiele statt Halluzination", async () => {
  const d = boot(); await tick();
  d.getElementById("intent-input").value = "backe mir einen apfelkuchen";
  d.getElementById("btn-intent").click();
  await tick();
  assert.ok(!d.getElementById("intent-help").hidden, "Hilfe sichtbar");
  assert.ok(d.querySelectorAll(".ex-intent").length >= 3, "Beispiel-Intents angeboten");
  assert.ok(d.querySelector("#canvas form[ds-form]"), "vorherige Vorschau bleibt");
  assert.equal(d.getElementById("btn-export-spec").disabled, false, "kein Gate ohne Intent-Sitzung");
});

await test("Intent: Beispiel-Laden beendet die Sitzung und hebt das Gate auf", async () => {
  const d = boot(); await tick();
  d.getElementById("intent-input").value = "Login mit E-Mail und Passwort";
  d.getElementById("btn-intent").click();
  await tick();
  assert.equal(d.getElementById("btn-export-spec").disabled, true);
  d.getElementById("btn-example").click();
  [...d.querySelectorAll(".ex-card")].find(c => c.dataset.example === "kontakt").click();
  await tick();
  assert.equal(d.getElementById("btn-export-spec").disabled, false, "Gate aufgehoben");
  assert.ok(d.getElementById("verify-panel").hidden, "Verifikationspanel geschlossen");
});

/* ---- Token-Editor: sehen, editieren, lokal persistieren, DTCG-Rueckweg ---- */

await test("Tokens-Tab: alle Tokens sichtbar, Semantics offen, Primitives eingeklappt", async () => {
  const d = boot(); await tick();
  d.getElementById("ctab-tokens").click();
  assert.ok(!d.getElementById("token-editor").hidden, "Editor sichtbar");
  assert.equal(d.getElementById("ctab-tokens").getAttribute("aria-selected"), "true");
  const rows = d.querySelectorAll(".tok-row");
  assert.ok(rows.length >= 90, `alle Tokens gelistet (${rows.length})`);
  const details = d.querySelectorAll("#token-groups > details");
  assert.equal(details.length, 2);
  assert.ok(details[0].hasAttribute("open"), "Semantics offen");
  assert.ok(!details[1].hasAttribute("open"), "Primitives eingeklappt");
  // Aliasse bleiben sichtbar: Semantic zeigt seine Primitive-Referenz.
  assert.match(d.querySelector(".tok-alias").textContent, /primitive\./);
});

await test("Tokens: Edit wirkt sofort als :root-Override und landet im localStorage", async () => {
  const d = boot(); await tick();
  const w = d.defaultView;
  d.getElementById("ctab-tokens").click();
  const input = [...d.querySelectorAll(".tok-row input")].find(i => i.getAttribute("aria-label") === "primitive.color.teal.600");
  assert.ok(input, "teal.600 editierbar");
  input.value = "#ff0000";
  input.dispatchEvent(new w.Event("input", { bubbles: true }));
  const st = d.getElementById("token-overrides");
  assert.match(st.textContent, /--ax-p-color-teal-600: #ff0000/, "Override-Styleblock aktiv");
  assert.match(w.localStorage.getItem("axds-token-overrides"), /#ff0000/, "persistiert");
  assert.ok(input.closest(".tok-row").hasAttribute("data-modified"));
  assert.match(d.getElementById("token-state").textContent, /1 Token überschrieben/);
});

await test("Tokens: Zuruecksetzen leert Overrides, Storage und Markierungen", async () => {
  const d = boot(); await tick();
  const w = d.defaultView;
  d.getElementById("ctab-tokens").click();
  const input = [...d.querySelectorAll(".tok-row input")].find(i => i.getAttribute("aria-label") === "primitive.color.teal.600");
  input.value = "#ff0000";
  input.dispatchEvent(new w.Event("input", { bubbles: true }));
  d.getElementById("btn-token-reset").click();
  assert.equal(d.getElementById("token-overrides").textContent, "");
  assert.equal(w.localStorage.getItem("axds-token-overrides"), null);
  assert.equal(d.querySelectorAll(".tok-row[data-modified]").length, 0);
});

await test("Tokens: Tab-Wechsel zurueck zur Spec laesst den Editor sauber verschwinden", async () => {
  const d = boot(); await tick();
  d.getElementById("ctab-tokens").click();
  d.getElementById("ctab-spec").click();
  assert.ok(d.getElementById("token-editor").hidden);
  assert.equal(d.getElementById("ctab-spec").getAttribute("aria-selected"), "true");
  assert.match(d.getElementById("spec-ta").value, /"pattern": "form"/, "Spec-Ansicht wiederhergestellt");
  assert.ok(!d.getElementById("spec-ta").readOnly);
});

/* ---- Quittung mit sichtbarer Folge + APG-Anker + harte Token-Validierung ---- */

await test("Verifikation sichtbar: unbestaetigte Elemente schweben, Quittung macht fest", async () => {
  const d = boot(); await tick();
  d.getElementById("intent-input").value = "Login mit E-Mail und Passwort";
  d.getElementById("btn-intent").click();
  await tick();
  const schwebend = d.querySelectorAll("#canvas [data-ax-unverified]");
  assert.ok(schwebend.length >= 2, "Felder mit unbestaetigten Annahmen schweben");
  assert.ok(!d.querySelector("#canvas form[data-ax-unverified]"), "Wurzel-Annahmen dimmen nicht die ganze Seite");
  const cb = [...d.querySelectorAll(".as-row input")].find(c => c.dataset.asPath.includes("[0].attrs.required"));
  cb.click();
  await tick();
  assert.ok(!d.querySelector('#canvas [data-ax-path="[0]"]').hasAttribute("data-ax-unverified"),
    "Abhaken macht das betroffene Element fest");
});

await test("Verifikation AM Prototyp: erfundener Inhalt traegt den stimmt-so-Knopf", async () => {
  const d = boot(); await tick();
  d.getElementById("intent-input").value = "Login mit E-Mail und Passwort";
  d.getElementById("btn-intent").click();
  await tick();
  const offen = [...d.querySelectorAll(".as-row input")].filter(c => !c.checked).length;
  assert.equal(d.querySelectorAll("#canvas .ax-assume-btn").length, offen,
    "jede offene Annahme hat genau einen Knopf im Prototyp");
  // Wurzel-Annahmen (Titel, Submit) sind nicht mehr unsichtbar: sie ankern am Inhalt.
  const h2 = d.querySelector("#canvas form > h2");
  assert.ok(h2.hasAttribute("data-ax-assume"), "der erfundene Titel selbst ist markiert");
  assert.ok(h2.querySelector(".ax-assume-btn"), "und genau dort bestaetigbar");
  assert.ok(d.querySelector("#canvas [ds-button] + .ax-assume-btn"),
    "Submit-Label-Knopf haengt NEBEN dem Button - kein Knopf im Knopf");
});

await test("Verifikation AM Prototyp: stimmt-so bestaetigt einzeln, alle -> Exporte frei", async () => {
  const d = boot(); await tick();
  d.getElementById("intent-input").value = "Login mit E-Mail und Passwort";
  d.getElementById("btn-intent").click();
  await tick();
  const vorher = d.querySelectorAll("#canvas .ax-assume-btn").length;
  assert.ok(vorher >= 3, "Titel, Submit und Pflicht-Annahmen sichtbar");
  d.querySelector("#canvas .ax-assume-btn").click();
  await tick();
  assert.equal(d.querySelectorAll("#canvas .ax-assume-btn").length, vorher - 1,
    "ein Knopf verschwindet - die Folge sitzt an der Stelle des Urteils");
  assert.equal([...d.querySelectorAll(".as-row input")].filter(c => c.checked).length, 1,
    "die Checkbox-Liste haelt Schritt - ein Zustand, zwei Sichten");
  let guard = 0;
  while (d.querySelector("#canvas .ax-assume-btn") && guard++ < 20) {
    d.querySelector("#canvas .ax-assume-btn").click();
    await tick();
  }
  assert.equal(d.getElementById("btn-export-spec").disabled, false, "alles am Prototyp bestaetigt -> Exporte frei");
  assert.match(d.getElementById("gate-note").textContent, /Exporte frei/);
});

await test("APG-Anker: Carve-out zeigt W3C-Link, native Patterns ihr Fundament", async () => {
  const d = boot(); await tick();
  d.getElementById("btn-example").click();
  [...d.querySelectorAll(".ex-card")].find(c => c.dataset.example === "adresse").click();
  await tick();
  d.querySelector("#canvas ds-combobox").click();
  const anchor = d.getElementById("apg-anchor");
  assert.match(anchor.textContent, /ARIA-CARVE-OUT/);
  assert.match(d.querySelector("#apg-anchor a").href, /w3\.org\/WAI\/ARIA\/apg/);
  d.querySelector("#canvas [ds-text-field]").click();
  assert.match(anchor.textContent, /natives Fundament: input/);
  assert.equal(anchor.querySelector("a"), null, "nativ braucht keinen APG-Link");
});

await test("Token-Validierung: harter Fail vor Anwendung – 'banana' wird nie CSS", async () => {
  const d = boot(); await tick();
  d.getElementById("ctab-tokens").click();
  const dim = [...d.querySelectorAll(".tok-row input")].find(i => i.getAttribute("aria-label") === "primitive.space.400");
  dim.value = "banana";
  dim.dispatchEvent(new d.defaultView.Event("input", { bubbles: true }));
  const st = d.getElementById("token-overrides");
  assert.ok(!st || !st.textContent.includes("banana"), "ungueltiger Wert wird nicht angewendet");
  assert.equal(d.defaultView.localStorage.getItem("axds-token-overrides"), null, "und nicht gespeichert");
  assert.ok(dim.closest(".tok-row").hasAttribute("data-invalid"));
  assert.match(d.getElementById("token-state").textContent, /nicht übernommen/);
});

await test("Kontrast live: WCAG-Verletzung erscheint beim Editieren, Reset raeumt auf", async () => {
  const d = boot(); await tick();
  d.getElementById("ctab-tokens").click();
  const txt = [...d.querySelectorAll(".tok-row input")].find(i => i.getAttribute("aria-label") === "semantic.color.text.default");
  txt.value = "#dddddd";
  txt.dispatchEvent(new d.defaultView.Event("input", { bubbles: true }));
  const tc = d.getElementById("token-contrast");
  assert.ok(!tc.hidden, "Kontrast-Warnung sichtbar");
  assert.match(tc.textContent, /Kontrast-Verletzung/);
  assert.match(tc.textContent, /Build-Gate/);
  d.getElementById("btn-token-reset").click();
  await tick();
  assert.ok(d.getElementById("token-contrast").hidden, "Reset entfernt die Warnungen");
});

/* ---- Design-Entscheidungen am Token: DTCG-$description lesbar ---- */

await test("Token-Beschreibungen: jedes Semantic hat Info-Toggle, Text kommt aus der Registry", async () => {
  const d = boot(); await tick();
  d.getElementById("ctab-tokens").click();
  const registry = JSON.parse(d.getElementById("registry-data").textContent);
  const semantics = d.querySelectorAll("#token-groups > details:first-child .tok-row");
  const infos = d.querySelectorAll("#token-groups > details:first-child .tok-info");
  assert.equal(infos.length, semantics.length, "jede Semantic-Zeile traegt den Info-Knopf");
  // Stichprobe: focus.ring erklaert seine Entscheidung
  const info = [...infos].find(i => i.getAttribute("aria-label").includes("focus.ring"));
  assert.equal(info.getAttribute("aria-expanded"), "false");
  info.click();
  assert.equal(info.getAttribute("aria-expanded"), "true");
  const desc = d.getElementById(info.getAttribute("aria-controls"));
  assert.ok(!desc.hidden, "Beschreibung sichtbar");
  assert.equal(desc.textContent, registry.tokens.semantic.color.focus.ring.$description, "Text ist Registry-Daten, nicht UI-Kopie");
  assert.match(desc.textContent, /Fokus-Signatur/);
});

await test("Token-Beschreibungen: Lese-Modus zeigt alle, Primitives bleiben ohne", async () => {
  const d = boot(); await tick();
  d.getElementById("ctab-tokens").click();
  d.getElementById("btn-token-desc").click();
  const sichtbar = [...d.querySelectorAll(".tok-desc")].filter(x => !x.hidden);
  assert.ok(sichtbar.length >= 53, `alle Semantics offen (${sichtbar.length})`);
  assert.equal(d.getElementById("btn-token-desc").getAttribute("aria-pressed"), "true");
  assert.equal(d.querySelectorAll("#token-groups > details:last-child .tok-info").length, 0,
    "Primitives sind Rohwerte – Entscheidungen wohnen in den Semantics");
  d.getElementById("btn-token-desc").click();
  assert.equal([...d.querySelectorAll(".tok-desc")].filter(x => !x.hidden).length, 0, "Toggle schliesst wieder");
});

await test("Marke: Wortmarke im Header, Favicon als data-URI, Punkt-x mit Kreuzungs-Luecke", async () => {
  const d = boot(); await tick();
  const svg = d.querySelector("header h1 svg");
  assert.ok(svg, "Wortmarke im Header");
  assert.equal(svg.getAttribute("aria-label"), "axds");
  assert.match(svg.innerHTML, /stroke-dasharray="14.5 5.66"/, "Teal faellt als Quadratpunkte");
  assert.ok(d.querySelector('link[rel="icon"][href^="data:image/svg+xml"]'), "Favicon self-contained");
});

await test("Neu extendet die Leiste in place: XXL-Textarea + Backdrop, EINE Pipeline", async () => {
  const d = boot(); await tick();
  d.getElementById("btn-new").click();
  const panel = d.getElementById("intent-panel");
  assert.ok(panel.hasAttribute("data-expanded"), "Leiste expandiert in place - kein Modal");
  assert.ok(!d.getElementById("intent-backdrop").hidden, "Backdrop dimmt den Rest");
  assert.equal(d.getElementById("intent-input").tagName, "TEXTAREA", "dasselbe Feld, mehrzeilig - kein Fokus-Teleport");
  assert.ok(d.querySelectorAll("#new-examples .ex-intent").length >= 3, "Gespraechsstarter vorhanden");
  d.getElementById("intent-input").value = "Login mit E-Mail und Passwort";
  d.getElementById("btn-intent").click();
  await tick();
  assert.ok(!panel.hasAttribute("data-expanded"), "Verstehen klappt die Leiste wieder ein");
  assert.ok(d.getElementById("intent-backdrop").hidden, "Backdrop weg");
  assert.ok(!d.getElementById("verify-panel").hidden, "gleiche Pipeline: Readback + Annahmen laufen");
});

await test("Intent-Expansion: Escape schliesst, Leer starten setzt zurueck", async () => {
  const d = boot(); await tick();
  d.getElementById("btn-new").click();
  d.dispatchEvent(new d.defaultView.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  assert.ok(!d.getElementById("intent-panel").hasAttribute("data-expanded"), "Escape klappt ein");
  d.getElementById("btn-new").click();
  d.getElementById("btn-new-empty").click();
  await tick();
  assert.ok(!d.getElementById("intent-panel").hasAttribute("data-expanded"), "Leer starten klappt ein");
  assert.ok(d.querySelector("#canvas [ds-stack]"), "leerer Stack als Startpunkt");
  assert.ok(d.getElementById("verify-panel").hidden, "keine Intent-Session");
});

await test("Pattern-Einstieg: alle Registry-Patterns kategorisiert, jedes genau einmal", async () => {
  const d = boot(); await tick();
  const chips = [...d.querySelectorAll("#pattern-categories .pat-chip")];
  const names = chips.map(c => c.dataset.pattern);
  assert.equal(new Set(names).size, names.length, "kein Pattern doppelt");
  const statusText = d.getElementById("status").textContent;
  const count = Number(statusText.match(/(\d+) Patterns/)[1]);
  assert.equal(names.length, count, "Kategorien decken die GANZE Registry ab - " + count + " Patterns");
  assert.ok(d.querySelectorAll("#pattern-categories .pat-cat").length >= 4, "sinnstiftende Gruppen");
  assert.ok(chips.every(c => c.querySelector(".badge")), "jeder Chip nennt sein Fundament (nativ/APG)");
});

await test("Pattern-Einstieg: JEDER Chip startet eine gueltige Spec im Governance-Kontext", async () => {
  const d = boot(); await tick();
  for (const chip of [...d.querySelectorAll("#pattern-categories .pat-chip")]) {
    chip.click(); await tick();
    assert.ok(!d.getElementById("status").hasAttribute("data-invalid"),
      "Chip '" + chip.dataset.pattern + "' liefert eine invalide Spec: " + d.getElementById("status").textContent);
    assert.ok(!d.getElementById("intent-panel").hasAttribute("data-expanded"), "Buehne klappt ein");
  }
});

await test("Dark-Chrome: Studio dunkel, Artefakt light - Toggle schaltet nur das Artefakt", async () => {
  const d = boot(); await tick();
  assert.equal(d.documentElement.getAttribute("data-theme"), "dark", "Chrome ist dark");
  const canvas = d.getElementById("canvas");
  assert.equal(canvas.getAttribute("data-theme"), "light", "Artefakt startet light - wie ausgeliefert");
  d.getElementById("btn-artifact-theme").click();
  assert.equal(canvas.getAttribute("data-theme"), "dark", "Toggle prueft das Dark-Mapping");
  assert.equal(d.documentElement.getAttribute("data-theme"), "dark", "Chrome bleibt unberuehrt");
  d.getElementById("btn-artifact-theme").click();
  assert.equal(canvas.getAttribute("data-theme"), "light", "und zurueck");
  assert.ok(d.querySelector(".site-nav a[href='./tokens.html']"), "gemeinsame Nav vorhanden");
});

console.log(`\n${passed} Studio-Tests gruen.`);
