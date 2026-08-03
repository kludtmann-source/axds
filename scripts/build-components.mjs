/**
 * Komponentenblatt -> dist/components.html.
 *
 * Entsteht wie die Landing: Spec (specs/components.json) + Expander +
 * Dokument-Shell - kein handgeschriebenes Markup. Jede Sektion zeigt das
 * ECHTE expandierte Pattern; Drift ist damit ausgeschlossen, weil es keine
 * zweite Quelle gibt.
 *
 * Dark ist Default (data-theme="dark" auf <html>). Der Beleg "ein System,
 * zwei Mappings": die letzte Sektion bekommt im Build data-theme="light" -
 * dieselben Semantics-Namen, das Light-Insel-Mapping aus build:css dreht
 * die Kaskade darunter zurueck. Ein deterministischer String-Schritt der
 * Shell, wie die @-Includes: dokumentiert und getestet, nie von Hand.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { expand, validate } from "../src/expander/expand.mjs";
import { BRAND, faviconDataUri, wordmarkSvg } from "../src/brand/mark.mjs";

const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
const tokensCss = readFileSync("dist/tokens.css", "utf8");
const componentsCss = readFileSync("src/styles/components.css", "utf8");
const geistSans = readFileSync("assets/fonts/Geist-Variable.woff2").toString("base64");
const geistMono600 = readFileSync("assets/fonts/GeistMono-SemiBold.woff2").toString("base64");

/* ---------- Build-Time-Includes (Teilmenge der Landing-Direktiven) ---------- */
function resolveInclude(value) {
  if (typeof value !== "string") return value;
  const carve = /^@carveout:(.+)$/.exec(value);
  if (carve) {
    const def = registry.patterns[carve[1]];
    if (!def) throw new Error(`@carveout: unbekanntes Pattern "${carve[1]}"`);
    return JSON.stringify({ a11y: { native: def.a11y.native, carveOut: def.a11y.carveOut } }, null, 2);
  }
  if (value.startsWith("@")) throw new Error(`Unbekannte Build-Time-Direktive: ${value}`);
  return value;
}
function resolveSpec(node) {
  const out = { ...node };
  if (node.slots) {
    out.slots = Object.fromEntries(Object.entries(node.slots).map(([k, v]) => [k, resolveInclude(v)]));
  }
  if (Array.isArray(node.children)) out.children = node.children.map(resolveSpec);
  return out;
}

const spec = resolveSpec(JSON.parse(readFileSync("specs/components.json", "utf8")));
const errors = validate(spec, registry);
if (errors.length) {
  for (const e of errors) console.error(`- [${e.code}] ${e.path}: ${e.message}`);
  process.exit(1);
}
let markup = expand(spec, registry);

/* Light-Insel: die LETZTE Sektion ist der Beleg "ein System, zwei Mappings".
   Der Marker ist strukturell (letztes <section ds-section) - deterministisch,
   durch test/components.test.mjs gepinnt. */
const lastSection = markup.lastIndexOf("<section ds-section=");
if (lastSection === -1) throw new Error("Komponentenblatt ohne Sektionen?");
markup = markup.slice(0, lastSection)
  + markup.slice(lastSection).replace("<section ds-section=", '<section data-theme="light" ds-section=');

const TITLE = "axds — Komponenten";
const DESCRIPTION = "Alle AXDS-Patterns als echtes Expander-Markup: Aktionen, Felder, Carve-out, Alerts — dark als Default, mit Light-Beleg.";

const shellCss = `
*, *::before, *::after { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body {
  margin: 0;
  font-family: "Geist", system-ui, -apple-system, "Segoe UI", sans-serif;
  background: var(--ax-color-surface-page);
  color: var(--ax-color-text-default);
  font-size: var(--ax-font-size-body);
  line-height: var(--ax-font-leading-normal);
  -moz-osx-font-smoothing: grayscale; -webkit-font-smoothing: antialiased;
}
main { display: block; }
.masthead {
  position: sticky; inset-block-start: 0; z-index: 30;
  display: grid; align-items: center; column-gap: var(--ax-space-gap-grid);
  grid-template-columns: 1fr min(var(--ax-font-measure-page), calc(100% - 2 * var(--ax-space-inset-region))) 1fr;
  padding-block: 0.65rem;
  background: rgba(7, 14, 11, 0.88);
  -webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px);
  border-block-end: 1px solid var(--ax-color-border-subtle);
}
.masthead svg { grid-column: 2; grid-row: 1; display: block; }
.masthead nav {
  grid-column: 2; grid-row: 1; justify-self: end;
  display: flex; gap: 1.4rem;
  font-family: "Geist Mono", ui-monospace, monospace; font-size: 0.8125rem; letter-spacing: 0.04em;
}
.masthead nav a { color: var(--ax-color-text-muted); text-decoration: none; }
.masthead nav a[aria-current="page"], .masthead nav a:hover, .masthead nav a:focus-visible { color: var(--ax-color-focus-ring); }
:focus-visible { outline-color: var(--ax-color-focus-ring); }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
}
`;

const html = `<!doctype html>
<html lang="de" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${TITLE}</title>
<meta name="description" content="${DESCRIPTION}">
<meta name="color-scheme" content="dark light">
<link rel="icon" href="${faviconDataUri()}">
<style>
@font-face { font-family: "Geist"; font-weight: 100 900; src: url(data:font/woff2;base64,${geistSans}) format("woff2"); }
@font-face { font-family: "Geist Mono"; font-weight: 600; src: url(data:font/woff2;base64,${geistMono600}) format("woff2"); }
${tokensCss}
${componentsCss}
${shellCss}
</style>
</head>
<body>
<header class="masthead">
  ${wordmarkSvg({ height: 42, coral: BRAND.coralNeon, teal: BRAND.tealNeon, ink: BRAND.inkOnDark })}
  <nav aria-label="Bereiche">
    <a href="./components.html" aria-current="page">komponenten</a>
    <a href="./tokens.html">tokens · dtcg</a>
    <a href="./studio.html">studio</a>
  </nav>
</header>
<main>
${markup}
</main>
</body>
</html>
`;

mkdirSync("dist", { recursive: true });
writeFileSync("dist/components.html", html);
console.log(`components.html geschrieben (${(html.length / 1024).toFixed(0)} KB)`);
