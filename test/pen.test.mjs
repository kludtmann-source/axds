import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { buildPen } from "../src/pen/pen.mjs";
import { expand } from "../src/expander/expand.mjs";
import { faviconDataUri } from "../src/brand/mark.mjs";

const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
const tokensCss = readFileSync("dist/tokens.css", "utf8");
const componentsCss = readFileSync("src/styles/components.css", "utf8");
const runtimeJs = readFileSync("src/runtime/runtime.js", "utf8");

let passed = 0;
function test(name, fn) { fn(); passed++; console.log(`ok   ${name}`); }

const spec = JSON.parse(readFileSync("specs/schaden-melden.json", "utf8"));
const pen = buildPen(spec, registry, { title: "T & <x>", tokensCss, componentsCss, runtimeJs, faviconHref: faviconDataUri() });

test("Pen: drei Zonen vorhanden und markiert", () => {
  assert.match(pen, /ZONE 1 · TOKENS/);
  assert.match(pen, /ZONE 2 · KOMPONENTEN-CSS/);
  assert.match(pen, /ZONE 3 · KANONISCHES MARKUP/);
  assert.match(pen, /id="ax-tokens"/);
  assert.match(pen, /id="ax-components"/);
  assert.match(pen, /READ-ONLY/);
});

test("Pen: enthaelt exakt das kanonische Expander-Markup", () => {
  assert.ok(pen.includes(expand(spec, registry)));
});

test("Pen: selbst-enthalten – Tokens, Komponenten-CSS und Runtime inline, kein Netz", () => {
  assert.ok(pen.includes("--ax-color-focus-ring"));
  assert.ok(pen.includes("[ds-text-field] > label"));
  assert.ok(pen.includes("customElements.define"));
  // data:-URIs sind self-contained (Favicon, eingebettete Fonts) - verboten
  // sind Referenzen, die ein NETZ brauchen.
  assert.ok(!/\b(?:src|href)="(?!data:)/.test(pen), "keine externen Referenzen");
  assert.match(pen, /<link rel="icon" href="data:image\/svg\+xml,/, "Marke als self-contained Favicon");
});

test("Pen: Token-Export eingebaut, Pfad-Map spricht DTCG", () => {
  assert.match(pen, /id="pen-export"/);
  assert.match(pen, /"--ax-color-focus-ring":"semantic\.color\.focus\.ring"/);
  assert.match(pen, /"--ax-p-/);
});

test("Pen: Titel wird escaped", () => {
  assert.match(pen, /<title>T &amp; &lt;x&gt;<\/title>/);
});

test("Pen: Determinismus – gleiche Inputs => byte-identisches File", () => {
  assert.equal(pen, buildPen(spec, registry, { title: "T & <x>", tokensCss, componentsCss, runtimeJs, faviconHref: faviconDataUri() }));
});

console.log(`\n${passed} Pen-Tests gruen.`);
