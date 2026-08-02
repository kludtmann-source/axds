/**
 * APG-Tastaturprotokoll fuer den einzigen Carve-out: <ds-combobox>.
 *
 * Der riskanteste Teil des Systems ist das eine Stueck handgeschriebenen
 * ARIA-Verhaltens - genau das laesst sich in jsdom nicht pruefen (kein
 * Fokus-/Sichtbarkeitsmodell). Dieser Test faehrt das W3C-APG-Protokoll
 * in einem ECHTEN Chromium: tippen -> filtern, Pfeiltasten ->
 * aria-activedescendant, Enter -> Commit, Escape/Blur -> schliessen.
 *
 * Guard-Skip wie bei den jsdom-Tests: ohne Playwright wird uebersprungen,
 * nicht gefailt (npm i playwright && npx playwright install chromium).
 * Chromium-Pfad per AXDS_CHROMIUM ueberschreibbar.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import { buildPen } from "../src/pen/pen.mjs";

let chromium;
try {
  ({ chromium } = await import("playwright"));
} catch {
  console.log("apg.test uebersprungen (playwright fehlt – npm i playwright && npx playwright install chromium).");
  process.exit(0);
}

const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
const spec = JSON.parse(readFileSync("specs/examples/adresse.json", "utf8"));
const page = buildPen(spec, registry, {
  title: "APG-Testseite",
  tokensCss: readFileSync("dist/tokens.css", "utf8"),
  componentsCss: readFileSync("src/styles/components.css", "utf8"),
  runtimeJs: readFileSync("src/runtime/runtime.js", "utf8")
});
mkdirSync("dist", { recursive: true });
writeFileSync("dist/apg-test.html", page);

const launchOpts = {};
if (process.env.AXDS_CHROMIUM) launchOpts.executablePath = process.env.AXDS_CHROMIUM;
const browser = await chromium.launch(launchOpts);
const p = await browser.newPage();
await p.goto("file://" + process.cwd() + "/dist/apg-test.html");

let passed = 0;
async function test(name, fn) { await fn(); passed++; console.log(`ok   ${name}`); }

const input = p.locator('ds-combobox input[role="combobox"]');
const listbox = p.locator('ds-combobox [role="listbox"]');

await test("APG: statisches Geruest steht im Markup, Popup initial zu", async () => {
  assert.equal(await input.getAttribute("aria-autocomplete"), "list");
  assert.ok(await input.getAttribute("aria-controls"), "aria-controls verdrahtet");
  assert.equal(await input.getAttribute("aria-expanded"), "false");
  assert.ok(await listbox.isHidden(), "Listbox initial verborgen");
});

await test("APG: Tippen filtert (contains) und oeffnet (aria-expanded=true)", async () => {
  await input.click();
  await input.pressSequentially("ber");
  assert.equal(await input.getAttribute("aria-expanded"), "true");
  assert.ok(await listbox.isVisible());
  const sichtbar = await p.locator('ds-combobox [role="option"]:not([hidden])').allTextContents();
  assert.deepEqual(sichtbar, ["Berlin"], "Filter 'ber' laesst nur Berlin uebrig");
});

await test("APG: ArrowDown setzt aria-activedescendant + aria-selected", async () => {
  await input.press("ArrowDown");
  const activeId = await input.getAttribute("aria-activedescendant");
  assert.ok(activeId, "activedescendant gesetzt");
  const active = p.locator("#" + activeId);
  assert.equal(await active.textContent(), "Berlin");
  assert.equal(await active.getAttribute("aria-selected"), "true");
});

await test("APG: Enter committet Wert + data-value, Popup schliesst", async () => {
  await input.press("Enter");
  assert.equal(await input.inputValue(), "Berlin");
  assert.equal(await p.locator("ds-combobox").getAttribute("data-value"), "berlin");
  assert.equal(await input.getAttribute("aria-expanded"), "false");
  assert.ok(await listbox.isHidden());
  assert.equal(await input.getAttribute("aria-activedescendant"), null, "kein haengender activedescendant");
});

await test("APG: Escape schliesst ohne Commit", async () => {
  await input.fill("");
  await input.press("h");
  assert.equal(await input.getAttribute("aria-expanded"), "true");
  await input.press("Escape");
  assert.equal(await input.getAttribute("aria-expanded"), "false");
  assert.equal(await input.inputValue(), "h", "Escape verwirft nicht den getippten Text");
});

await test("APG: ArrowUp/ArrowDown navigieren, Grenzen sind hart (kein Wrap)", async () => {
  await input.fill("");
  await input.press("ArrowDown");
  await input.press("ArrowDown");
  const second = await input.getAttribute("aria-activedescendant");
  await input.press("ArrowUp");
  await input.press("ArrowUp");
  const first = await input.getAttribute("aria-activedescendant");
  assert.notEqual(first, second);
  await input.press("ArrowUp");
  assert.equal(await input.getAttribute("aria-activedescendant"), first, "am Anfang bleibt der Anfang");
});

await test("APG: Blur schliesst das Popup (kein haengendes Overlay)", async () => {
  await p.locator("input#" + (await p.locator("[ds-text-field] input").first().getAttribute("id"))).focus();
  assert.equal(await input.getAttribute("aria-expanded"), "false");
});

await test("No-JS-Fallback: ohne Runtime bleibt ein bedienbares Textfeld", async () => {
  const noJs = await browser.newContext({ javaScriptEnabled: false });
  const p2 = await noJs.newPage();
  await p2.goto("file://" + process.cwd() + "/dist/apg-test.html");
  const in2 = p2.locator('ds-combobox input[role="combobox"]');
  await in2.fill("Freitext bleibt möglich");
  assert.equal(await in2.inputValue(), "Freitext bleibt möglich");
  await noJs.close();
});

await browser.close();
console.log(`\n${passed} APG-Tests gruen (echtes Chromium, Tastatur nach W3C APG).`);
