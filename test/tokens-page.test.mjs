/** DTCG-Seiten-Tests: dist/tokens.html behauptet nie etwas anderes als die
 *  Registry und das Kontrast-Gate - jede gezeigte Zahl ist nachgerechnet. */
import { readFileSync, existsSync } from "node:fs";
import assert from "node:assert/strict";
import { contrastRatio } from "../src/tokens/overrides.mjs";

if (!existsSync("node_modules/jsdom")) {
  console.log("tokens-page.test uebersprungen (jsdom fehlt – npm install).");
  process.exit(0);
}
const { JSDOM } = await import("jsdom");

let passed = 0;
async function test(name, fn) { await fn(); passed++; console.log(`ok   ${name}`); }

const html = readFileSync("dist/tokens.html", "utf8");
const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
const tokens = registry.tokens;
const doc = new JSDOM(html).window.document;

function resolvePath(path) { let c = tokens; for (const s of path.split(".")) c = c?.[s]; return c; }
function resolveValue(raw) {
  const m = /^\{(primitive\..+)\}$/.exec(String(raw));
  return m ? resolvePath(m[1])?.$value ?? raw : raw;
}

await test("DTCG-Seite: jede Primitive-Stufe erscheint byte-gleich als Swatch", async () => {
  const shown = [...doc.querySelectorAll(".swatch figcaption code")].map(c => c.textContent);
  let n = 0;
  for (const [fam, levels] of Object.entries(tokens.primitive.color)) {
    for (const [level, def] of Object.entries(levels)) {
      if (level.startsWith("$")) continue;
      n++;
      assert.ok(shown.includes(def.$value), `Primitive fehlt/abweichend: ${fam}.${level}`);
    }
  }
  assert.equal(doc.querySelectorAll(".swatch").length, n, "genau eine Swatch pro Primitive");
});

await test("DTCG-Seite: NEU-Markierung kommt aus $extensions.axds.since, nicht aus Pflege", async () => {
  let neuInRegistry = 0;
  for (const levels of Object.values(tokens.primitive.color)) {
    for (const [level, def] of Object.entries(levels)) {
      if (!level.startsWith("$") && def.$extensions?.axds?.since) neuInRegistry++;
    }
  }
  assert.equal(doc.querySelectorAll(".swatch[data-neu]").length, neuInRegistry,
    "NEU-Swatches = since-Marker in der Registry");
});

await test("DTCG-Seite: Dark-Semantics vollstaendig, mit Begruendung und aufgeloestem Wert", async () => {
  const rows = [...doc.querySelectorAll("tbody tr")];
  const reg = [];
  (function walk(node, path) {
    for (const [k, v] of Object.entries(node)) {
      if (k.startsWith("$")) continue;
      if (v && typeof v === "object" && "$value" in v) reg.push({ path: [...path, k], def: v });
      else if (v && typeof v === "object") walk(v, [...path, k]);
    }
  })(tokens.semantic.color.dark, []);
  assert.equal(rows.length, reg.length, "eine Zeile pro Dark-Semantic");
  for (const { path, def } of reg) {
    const row = rows.find(r => r.querySelector("th code").textContent === "color." + path.join("."));
    assert.ok(row, "Zeile fehlt: " + path.join("."));
    assert.ok(row.textContent.includes(resolveValue(def.$value)), "aufgeloester Wert fehlt: " + path.join("."));
    assert.ok(row.textContent.includes(def.$description.slice(0, 30)), "Begruendung fehlt: " + path.join("."));
  }
});

await test("DTCG-Seite: jede Kontrast-Karte zeigt die Gate-Rechnung, alle bestehen", async () => {
  const pairs = (tokens.contrast ?? []).filter(p => p.fg.includes(".dark."));
  const cards = [...doc.querySelectorAll(".ck")];
  assert.equal(cards.length, pairs.length, "eine Karte pro Dark-Paar");
  for (const p of pairs) {
    const ratio = Math.round(contrastRatio(
      resolveValue(resolvePath(p.fg).$value), resolveValue(resolvePath(p.bg).$value)) * 100) / 100;
    const card = cards.find(c => c.textContent.includes(p.context));
    assert.ok(card, "Karte fehlt: " + p.context);
    assert.ok(card.textContent.includes(ratio + ":1"), `Ratio weicht vom Gate ab (${p.context}: ${ratio})`);
    assert.ok(!card.hasAttribute("data-fail"), "Paar faellt durch: " + p.context);
  }
});

await test("DTCG-Seite: der DTCG-Block ist das echte Dark-Mapping", async () => {
  const pre = doc.querySelector("pre.dtcg").textContent;
  const parsed = JSON.parse(pre);
  assert.deepEqual(parsed.semantic.color.dark, tokens.semantic.color.dark,
    "Copy-Paste-Block == Registry, keine zweite Wahrheit");
});

await test("DTCG-Seite: kein Skript, self-contained, dark", async () => {
  assert.equal(doc.querySelectorAll("script").length, 0);
  assert.equal(doc.documentElement.getAttribute("data-theme"), "dark");
  const refs = [...doc.querySelectorAll("link[href], img[src], iframe[src]")]
    .filter(el => !(el.matches('link[rel="icon"]') && el.getAttribute("href").startsWith("data:")));
  assert.equal(refs.length, 0);
});

console.log(`\n${passed} DTCG-Seiten-Tests gruen.`);
