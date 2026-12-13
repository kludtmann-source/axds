/**
 * CX Labs demo page -> dist/cx-labs.html.
 *
 * Built like the landing and the component sheet: spec (specs/cx-labs.json) +
 * expander + document shell - no hand-written markup. The page is
 * the contract of the CX Labs demo: it describes in prose what the demo does,
 * which manifestation of the supporting UI appears in which case
 * (tight anchor -> inline in the form flow, diffuse signal -> aside) and how
 * to trigger both cases. The aside in case B is the real
 * aside pattern from the registry - the page shows the manifestation
 * by using it.
 *
 * Deliberately WITHOUT runtime JS: like the landing, this page uses no
 * interactive pattern. The recorder and detectors of the actual demo
 * only come with the demo itself (src/cx/), not with its contract.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { expand, validate } from "../src/expander/expand.mjs";
import { BRAND, faviconDataUri, wordmarkSvg } from "../src/brand/mark.mjs";

const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
const tokensCss = readFileSync("dist/tokens.css", "utf8");
const componentsCss = readFileSync("src/styles/components.css", "utf8");
const geistSans = readFileSync("assets/fonts/Geist-Variable.woff2").toString("base64");
const geistMono600 = readFileSync("assets/fonts/GeistMono-SemiBold.woff2").toString("base64");

const TITLE = "axds — CX Labs: Wer feststeckt, sendet.";
const DESCRIPTION =
  "Die CX-Labs-Demo von AXDS: Struggle-Detektoren erkennen Reibung im Verhalten. " +
  "Enger Anker → Hilfe inline im Formularflow, diffuses Signal → Orientierung im Aside. " +
  "Und wer nicht feststeckt, sieht nichts.";

const spec = JSON.parse(readFileSync("specs/cx-labs.json", "utf8"));
const errors = validate(spec, registry);
if (errors.length) {
  console.error("CX-Labs-Spec ungueltig – kein Rendering:");
  for (const e of errors) console.error(`  - [${e.code}] ${e.path}: ${e.message}`);
  process.exit(1);
}
const markup = expand(spec, registry);

/* ---------- Document shell (identical to the component sheet) ---------- */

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
  -moz-osx-font-smoothing: grayscale;
  -webkit-font-smoothing: antialiased;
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
    <a href="./index.html">start</a>
    <a href="./components.html">komponenten</a>
    <a href="./cx-labs.html" aria-current="page">cx labs</a>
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
writeFileSync("dist/cx-labs.html", html);
console.log(`cx-labs.html geschrieben (${(html.length / 1024).toFixed(0)} KB)`);
