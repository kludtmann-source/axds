/** Tokens -> dist/tokens.css.
 *  Primitives:  --ax-p-<pfad>   (nie von Komponenten konsumiert)
 *  Semantics:   --ax-<pfad>     referenzieren Primitives via var() – Aliasse bleiben sichtbar.
 *  Volle Pfade inkl. idle/default-Segmenten werden erhalten. */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const tokens = JSON.parse(readFileSync("registry/tokens.json", "utf8"));

function collect(node, path) {
  const out = [];
  (function rec(n, p) {
    for (const [key, val] of Object.entries(n)) {
      if (key.startsWith("$")) continue;
      if (val && typeof val === "object" && "$value" in val) out.push({ path: [...p, key], value: val.$value });
      else if (val && typeof val === "object") rec(val, [...p, key]);
    }
  })(node, path);
  return out;
}

const prim = collect(tokens.primitive, []);
const sem = collect(tokens.semantic, []);

const primName = p => `--ax-p-${p.join("-")}`;
const semName = p => `--ax-${p.join("-")}`;

function resolveRef(value) {
  const m = /^\{primitive\.(.+)\}$/.exec(value);
  if (!m) return { css: value, raw: value };
  const path = m[1].split(".");
  const target = prim.find(t => t.path.join(".") === path.join("."));
  if (!target) throw new Error(`Unaufgeloeste Token-Referenz: ${value}`);
  return { css: `var(${primName(target.path)})`, raw: target.value };
}

/* Der dark.-Zweig (semantic.<gruppe>.dark.*) ist ein zweites Mapping auf
   dieselben Primitives: er wird als [data-theme="dark"]-Block mit DENSELBEN
   Variablennamen emittiert (das "dark"-Segment faellt aus dem Namen) -
   components.css bleibt byte-identisch, es konsumiert nur Semantics. */
const light = sem.filter(t => t.path[1] !== "dark");
const dark = sem.filter(t => t.path[1] === "dark")
  .map(t => ({ ...t, path: [t.path[0], ...t.path.slice(2)] }));

let css = `/* AXDS Tokens – generiert aus registry/tokens.json. Nicht von Hand editieren. */\n:root {\n`;
css += `  /* Schicht 1: Primitives (nur von Semantics referenziert) */\n`;
for (const t of prim) css += `  ${primName(t.path)}: ${t.value};\n`;
css += `\n  /* Schicht 2: Semantics (einzige Konsum-Schicht fuer Komponenten) */\n`;
for (const t of light) css += `  ${semName(t.path)}: ${resolveRef(t.value).css};\n`;
css += `}\n`;
if (dark.length) {
  css += `\n/* Neon-Dark-Skin: zweites Semantics-Mapping, gleiche Namen, gleiche Primitives */\n[data-theme="dark"] {\n`;
  for (const t of dark) css += `  ${semName(t.path)}: ${resolveRef(t.value).css};\n`;
  css += `}\n`;
  /* Light-Inseln IN dunklen Seiten (Komponentenblatt-Beleg, Studio-Liveview):
     dieselben Light-Werte noch einmal als Attribut-Block, damit ein Wrapper
     mit data-theme="light" die Kaskade unterhalb von [data-theme=dark] dreht. */
  css += `\n/* Light-Insel: dreht die Kaskade innerhalb dunkler Seiten zurueck */\n[data-theme="light"] {\n`;
  for (const t of light) css += `  ${semName(t.path)}: ${resolveRef(t.value).css};\n`;
  css += `}\n`;
}

mkdirSync("dist", { recursive: true });
writeFileSync("dist/tokens.css", css);
console.log(`tokens.css geschrieben (${prim.length} Primitives, ${sem.length} Semantics)`);
