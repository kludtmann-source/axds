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
  const dom = new JSDOM(html, { runScripts: "dangerously", pretendToBeVisual: true });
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
  assert.ok(d.querySelectorAll(".ax-plus").length >= 8);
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
  assert.match(shown, /<form ds-form name="schaden-melden"/);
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

console.log(`\n${passed} Studio-Tests gruen.`);
