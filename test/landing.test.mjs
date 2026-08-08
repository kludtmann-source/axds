/** Landingpage-Tests: Die Seite ist Expander-Output, kein handgeschriebenes HTML.
 *  Geprueft wird genau das, was diese Behauptung tragen muss – dass jedes Element
 *  aus einem Pattern stammt, dass kein Skript ausgeliefert wird, dass die
 *  Build-Time-Includes wirklich aufgeloest wurden (kein "@spec:" im Output) und
 *  dass axe-core ueber der fertigen Seite sauber ist.
 *  Laeuft nur mit installierten devDependencies (jsdom, axe-core) – wie die Gates. */
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { expand, validate } from "../src/expander/expand.mjs";

if (!existsSync("node_modules/jsdom") || !existsSync("node_modules/axe-core")) {
  console.log("landing.test uebersprungen (jsdom/axe-core fehlen – npm install).");
  process.exit(0);
}
const { JSDOM } = await import("jsdom");
const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve("axe-core"), "utf8");

let passed = 0;
async function test(name, fn) { await fn(); passed++; console.log(`ok   ${name}`); }

const html = readFileSync("dist/index.html", "utf8");
const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
const dom = new JSDOM(html, { runScripts: "outside-only", pretendToBeVisual: true });
const doc = dom.window.document;

await test("Landing: kein Runtime-JS – die Seite traegt ohne JavaScript", async () => {
  assert.equal(doc.querySelectorAll("script").length, 0, "die Landingpage benutzt kein interaktives Pattern");
  assert.equal(doc.querySelectorAll("[onclick], [onload]").length, 0);
});

await test("Landing: selbst-enthalten – kein externer Request", async () => {
  // Einzige erlaubte Referenz: das Marken-Favicon als data:-URI (kein Request).
  const refs = [...doc.querySelectorAll("link[href], img[src], iframe[src]")]
    .filter(el => !(el.matches('link[rel="icon"]') && el.getAttribute("href").startsWith("data:")));
  assert.equal(refs.length, 0);
  assert.ok(doc.querySelector('link[rel="icon"][href^="data:image/svg+xml"]'), "Marken-Favicon vorhanden");
  assert.ok(!/https?:\/\/[^"']*\.(css|js)\b/.test(html), "keine externen Stylesheets/Skripte");
});

await test("Landing: jedes Element traegt ein ds-Attribut oder ist dessen native Struktur", async () => {
  // Wurzel ist das Pattern `page` – nichts davor, nichts daneben.
  const main = doc.querySelector("main");
  assert.equal(main.children.length, 1);
  assert.ok(main.firstElementChild.hasAttribute("ds-page"));
  // Keine Klassen: das kanonische Markup traegt keinen Styling-Overhead.
  assert.equal(doc.querySelectorAll("main [class]").length, 0, "Landing-Markup ist klassenfrei");
});

await test("Landing: Build-Time-Includes sind aufgeloest, nicht durchgereicht", async () => {
  assert.ok(!html.includes("@spec:"), "@spec: nicht aufgeloest");
  assert.ok(!html.includes("@markup:"), "@markup: nicht aufgeloest");
  assert.ok(!html.includes("@carveout:"), "@carveout: nicht aufgeloest");
  assert.ok(!html.includes("@count:"), "@count: nicht aufgeloest");
  assert.ok(!html.includes("@errors:"), "@errors: nicht aufgeloest");
  // Die Kennzahl stammt aus der Registry, nicht aus einer gepflegten Zahl im Text.
  const n = String(Object.keys(registry.patterns).length);
  assert.ok(doc.querySelector("main").textContent.includes(n + " Patterns"), "Pattern-Anzahl kommt aus der Registry in den Artikeltext");
});

await test("Landing: gezeigtes Markup ist echtes Expander-Ergebnis, nicht abgetippt", async () => {
  const erwartet = expand(JSON.parse(readFileSync("specs/landing-demo.json", "utf8")), registry);
  const gezeigt = [...doc.querySelectorAll("[ds-code-sample] > pre")].map(p => p.textContent);
  assert.ok(gezeigt.includes(erwartet), "kein Code-Block enthaelt das exakte Expander-Ergebnis");
});

await test("Landing: genau eine h1, Ueberschriftenebenen ohne Sprung", async () => {
  assert.equal(doc.querySelectorAll("main h1").length, 1);
  const levels = [...doc.querySelectorAll("main h1, main h2, main h3, main h4")]
    .map(h => Number(h.tagName[1]));
  for (let i = 1; i < levels.length; i++) {
    assert.ok(levels[i] <= levels[i - 1] + 1, `Ebenensprung von h${levels[i - 1]} auf h${levels[i]}`);
  }
});

await test("Landing: jeder Abschnitt ist eine benannte Region", async () => {
  const sections = [...doc.querySelectorAll("section[ds-section]")];
  assert.equal(sections.length, 3, "Gedanke, Gates, CTA - die kondensierte Neon-Struktur");
  for (const s of sections) {
    const id = s.getAttribute("aria-labelledby");
    assert.ok(id, "section ohne aria-labelledby");
    assert.ok(doc.getElementById(id), `aria-labelledby zeigt ins Leere: ${id}`);
  }
  const ids = sections.map(s => s.getAttribute("aria-labelledby"));
  assert.equal(new Set(ids).size, ids.length, "IDs muessen eindeutig sein");
});

await test("Landing: kein href mit ausfuehrbarem Schema", async () => {
  for (const a of doc.querySelectorAll("a[href]")) {
    const href = a.getAttribute("href");
    assert.match(href, /^(https:\/\/|#|\.\/)/, `unerlaubtes href-Schema: ${href}`);
    assert.ok(a.textContent.trim().length >= 4, `Linktext zu kurz: "${a.textContent}"`);
  }
});

await test("Landing: axe-core sauber ueber der fertigen Seite", async () => {
  dom.window.eval(axeSource);
  const results = await dom.window.axe.run(doc.documentElement, {
    rules: { "color-contrast": { enabled: false } } // jsdom hat kein Layout
  });
  for (const v of results.violations) {
    console.error(`  - [${v.id}] ${v.impact}: ${v.help}`);
    for (const n of v.nodes.slice(0, 3)) console.error(`      ${n.html.slice(0, 140)}`);
  }
  assert.equal(results.violations.length, 0, "axe-Violations auf der Landingpage");
});

/* ---- Intent-first-Umbau: Statement, Aside, Reveal, Deutsch ---- */

await test("Landing: deutsch, Intent-first – h1 fuehrt mit dem Satz", async () => {
  assert.equal(doc.documentElement.getAttribute("lang"), "de");
  assert.match(doc.querySelector("main h1").textContent, /Gesagt\. Geprüft\. Gebaut\./);
  assert.equal(doc.querySelector("[ds-hero]").getAttribute("ds-hero"), "plakat", "Plakat-Hero traegt die XXXXXXL-Stufe");
  assert.ok(doc.querySelector("body > header.masthead svg[aria-label='axds']"), "Wortmarke gross im Masthead");
});

await test("Landing: Statement ist XXL-<p>, kein Heading – Outline bleibt sauber", async () => {
  const st = doc.querySelector('[ds-statement][ds-tone="accent"]');
  assert.ok(st, "Akzent-Statement vorhanden");
  assert.equal(st.tagName, "P");
  assert.equal(st.getAttribute("ds-statement"), "ultra");
  assert.match(st.textContent, /lingua franca/);
  const these = doc.querySelector('[ds-statement][ds-tone="ink"]');
  assert.ok(these, "These-Statement vorhanden");
  assert.equal(these.tagName, "P");
  assert.match(these.textContent, /nicht Markup, sondern Verträge/);
});

await test("Landing: Neon-Dark ist Default - Theme als Attribut, Semantics unveraendert", async () => {
  assert.equal(doc.documentElement.getAttribute("data-theme"), "dark");
  assert.ok(html.includes('[data-theme="dark"]'), "Dark-Block aus build:css eingebettet");
  assert.ok(html.includes("--ax-color-action-primary-bg-idle: var(--ax-p-color-teal-neon)"),
    "Neon-Aktion kommt als Alias aus der Registry");
});

await test("Landing: Gates als Grid - fuenf Gates plus die Begruendung", async () => {
  const feats = [...doc.querySelectorAll("[ds-feature]")];
  assert.equal(feats.length, 6, "5 Gates + Warum-Karte");
  const titles = feats.map(f => f.querySelector("[ds-title]").textContent).join(" | ");
  for (const g of ["Kontrast", "axe", "Soundness", "Tastatur", "Byte-genaue"]) {
    assert.ok(titles.includes(g), "Gate fehlt: " + g);
  }
});

await test("Landing: Hero traegt die animierte Bildmarke - CSS-Choreografie, 0 Byte JS", async () => {
  const mark = doc.querySelector('[ds-hero="plakat"] > [ds-illustration-mark]');
  assert.ok(mark, "illustration-mark im Plakat-Hero");
  assert.equal(mark.getAttribute("aria-hidden"), "true", "dekorativ");
  assert.equal(mark.querySelectorAll('[ds-stroke="accent"]').length, 4, "vier Punktsegmente");
  assert.ok(html.includes("ax-mark-draw"), "Zeichnen-Choreografie vorhanden");
  const guard = html.indexOf("@media (prefers-reduced-motion: no-preference)");
  assert.ok(guard !== -1 && guard < html.indexOf("ax-mark-dot"), "Choreografie reduced-motion-bewacht");
  assert.equal(doc.querySelectorAll("script").length, 0, "weiterhin 0 Byte JS");
});

await test("Landing: Invarianten-Panel zeigt die echte Fehlerliste dieses Builds", async () => {
  const invalidSpec = JSON.parse(readFileSync("specs/landing-invalid.json", "utf8"));
  const errors = validate(invalidSpec, registry);
  assert.ok(errors.length >= 2, "die Panel-Spec ist wirklich invalide (Label fehlt, Attribut erfunden)");
  const erwartet = [
    "ExpansionError — es entsteht kein Markup.",
    ...errors.map(e => `- [${e.code}] ${e.path}: ${e.message}`),
  ].join("\n");
  const bloecke = [...doc.querySelectorAll("[ds-code-sample] > pre")].map(p => p.textContent);
  assert.ok(bloecke.includes(erwartet), "kein Code-Block zeigt die exakte Fehlerliste des Expanders");
  assert.ok(bloecke.includes(JSON.stringify(invalidSpec, null, 2)), "die invalide Spec selbst wird gezeigt");
  assert.ok(doc.querySelector("[ds-split] [ds-code-sample]"), "das Panel steht im split-Pattern");
});

await test("Landing: Stat-Row aus der Registry, Statement-Akzent rationiert", async () => {
  const werte = [...doc.querySelectorAll("[ds-stat] > [ds-value]")].map(e => e.textContent);
  assert.ok(werte.includes(String(Object.keys(registry.patterns).length)), "Pattern-Zahl aus der Registry");
  assert.equal(doc.querySelectorAll('[ds-statement][ds-tone="accent"]').length, 1, "genau EIN Akzent-Statement");
  assert.equal(doc.querySelectorAll('[ds-statement][ds-tone="warm"]').length, 1, "genau EIN warmes Statement");
});

await test("Landing: Scroll-Reveal doppelt bewacht, weiterhin 0 Byte JS", async () => {
  assert.ok(html.includes("animation-timeline: view()"), "CSS-Scroll-Reveal vorhanden");
  const revealIdx = html.indexOf("animation-timeline: view()");
  const guardIdx = html.indexOf("@media (prefers-reduced-motion: no-preference)");
  const supportsIdx = html.indexOf("@supports (animation-timeline: view())");
  assert.ok(guardIdx !== -1 && guardIdx < revealIdx, "hinter prefers-reduced-motion");
  assert.ok(supportsIdx !== -1 && supportsIdx < revealIdx, "hinter @supports");
  assert.equal(doc.querySelectorAll("script").length, 0, "Reveal ist CSS, kein JS");
});

console.log(`\n${passed} Landing-Tests gruen.`);
