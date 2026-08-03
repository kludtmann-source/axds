/** Komponentenblatt-Tests: dist/components.html ist Expander-Output mit
 *  Dark-Default und einer Light-Insel als Beleg "ein System, zwei Mappings". */
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { expand } from "../src/expander/expand.mjs";

if (!existsSync("node_modules/jsdom") || !existsSync("node_modules/axe-core")) {
  console.log("components.test uebersprungen (jsdom/axe-core fehlen – npm install).");
  process.exit(0);
}
const { JSDOM } = await import("jsdom");
const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve("axe-core"), "utf8");

let passed = 0;
async function test(name, fn) { await fn(); passed++; console.log(`ok   ${name}`); }

const html = readFileSync("dist/components.html", "utf8");
const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
const dom = new JSDOM(html, { runScripts: "outside-only", pretendToBeVisual: true });
const doc = dom.window.document;

await test("Komponentenblatt: Expander-Output, kein Skript, self-contained", async () => {
  assert.equal(doc.querySelectorAll("script").length, 0);
  assert.ok(doc.querySelector("main > [ds-page]"), "Wurzel ist das page-Pattern");
  const refs = [...doc.querySelectorAll("link[href], img[src], iframe[src]")]
    .filter(el => !(el.matches('link[rel="icon"]') && el.getAttribute("href").startsWith("data:")));
  assert.equal(refs.length, 0, "kein externer Request");
});

await test("Komponentenblatt: Markup ist echtes Expander-Ergebnis der Spec", async () => {
  // Byte-Vergleich gegen expand() - abzueglich des dokumentierten
  // Light-Insel-Attributs, das die Shell deterministisch ergaenzt.
  const spec = JSON.parse(readFileSync("specs/components.json", "utf8"));
  const resolve = n => ({ ...n,
    slots: n.slots && Object.fromEntries(Object.entries(n.slots).map(([k, v]) =>
      [k, typeof v === "string" && v.startsWith("@carveout:")
        ? JSON.stringify({ a11y: { native: registry.patterns[v.slice(10)].a11y.native, carveOut: registry.patterns[v.slice(10)].a11y.carveOut } }, null, 2)
        : v])),
    children: n.children?.map(resolve) });
  const erwartet = expand(resolve(spec), registry);
  const main = html.slice(html.indexOf("<main>") + 7, html.indexOf("</main>"));
  assert.equal(main.trim().replace(' data-theme="light"', ""), erwartet.trim(),
    "dist weicht vom Expander ab - es gibt keine zweite Quelle");
});

await test("Komponentenblatt: dark als Default, letzte Sektion ist die Light-Insel", async () => {
  assert.equal(doc.documentElement.getAttribute("data-theme"), "dark");
  const sections = [...doc.querySelectorAll("section[ds-section]")];
  const light = doc.querySelector('section[data-theme="light"]');
  assert.ok(light, "Light-Insel vorhanden");
  assert.equal(sections[sections.length - 1], light, "die LETZTE Sektion traegt den Beleg");
  assert.ok(html.includes('[data-theme="light"] {'), "Light-Insel-Mapping aus build:css eingebettet");
});

await test("Komponentenblatt: Gruppen vollstaendig - Aktionen, Felder, Carve-out, Alerts", async () => {
  assert.ok(doc.querySelectorAll("[ds-button]").length >= 4, "Button-Varianten");
  assert.ok(doc.querySelector('[ds-text-field] [aria-invalid="true"]'), "invalid-Zustand gezeigt");
  assert.ok(doc.querySelector("ds-combobox"), "Carve-out vorhanden");
  assert.ok([...doc.querySelectorAll("[ds-code-sample] pre")].some(pre => pre.textContent.includes('"carveOut"')), "@carveout-Direktive aufgeloest");
  for (const tone of ["info", "success", "warning", "danger"]) {
    assert.ok(doc.querySelector(`[ds-alert="${tone}"]`), "Alert-Ton fehlt: " + tone);
  }
});

await test("Komponentenblatt: axe-core sauber", async () => {
  dom.window.eval(axeSource);
  const results = await dom.window.axe.run(doc.documentElement, {
    rules: { "color-contrast": { enabled: false } }
  });
  for (const v of results.violations) console.error(`  - [${v.id}] ${v.impact}: ${v.help}`);
  assert.equal(results.violations.length, 0);
});

console.log(`\n${passed} Komponentenblatt-Tests gruen.`);
