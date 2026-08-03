/**
 * Landingpage = Expander-Output.
 *
 * Die Seite ist keine Beschreibung des Design Systems, sondern ein Erzeugnis
 * davon: specs/landing.json laeuft durch denselben validate()/expand()-Pfad wie
 * jedes Formular, wird von denselben semantischen Tokens gestylt und vom selben
 * A11y-Gate geprueft. Dieses Skript liefert ausschliesslich die Dokument-Shell
 * (doctype, head, <main>) – exakt wie build-ssr.mjs und build-pen.mjs.
 *
 * Build-Time-Includes: Damit die gezeigten Beispiele nicht abgetippt sind und
 * deshalb auch nicht driften koennen, ersetzt dieses Skript vor der Expansion
 * vier Direktiven in Slot-Texten – alle vier lesen aus dem Repository bzw. der
 * Registry, keine davon erzeugt Markup:
 *
 *   @spec:<datei>        die Spec-Datei als formatiertes JSON
 *   @markup:<datei>      das Markup, das der Expander fuer diese Datei liefert
 *   @carveout:<pattern>  der a11y-Block des Patterns aus der Registry
 *   @count:patterns      Anzahl Patterns   |   @count:carveouts  Anzahl Carve-outs
 *
 * Bewusst OHNE Runtime-JS: die Landingpage benutzt kein interaktives Pattern,
 * also wird auch kein Skript ausgeliefert. Die Seite ist der einfachste Beleg
 * fuer die Behauptung, dass das kanonische Markup ohne JavaScript traegt.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { expand, validate, escapeHtml } from "../src/expander/expand.mjs";
import { faviconDataUri, wordmarkSvg } from "../src/brand/mark.mjs";

const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
const tokensCss = readFileSync("dist/tokens.css", "utf8");
const componentsCss = readFileSync("src/styles/components.css", "utf8");
const geistSans = readFileSync("assets/fonts/Geist-Variable.woff2").toString("base64");
const geistMono600 = readFileSync("assets/fonts/GeistMono-SemiBold.woff2").toString("base64");

const TITLE = "axds — Gesagt. Geprüft. Gebaut.";
const DESCRIPTION =
  "A11y-first, AI-ready: Aus einem Satz wird eine geprüfte Spezifikation, daraus " +
  "deterministisch barrierefreies HTML. Registry + Expander, fünf Gates, null Runtime-JS.";

/* ---------- Build-Time-Includes ---------- */

const countPatterns = () => String(Object.keys(registry.patterns).length);
const countCarveOuts = () =>
  String(Object.values(registry.patterns).filter(d => d.a11y?.native === null).length);

function resolveInclude(value) {
  if (typeof value !== "string") return value;

  const spec = /^@spec:(.+)$/.exec(value);
  if (spec) return JSON.stringify(JSON.parse(readFileSync(spec[1], "utf8")), null, 2);

  const markup = /^@markup:(.+)$/.exec(value);
  if (markup) return expand(JSON.parse(readFileSync(markup[1], "utf8")), registry);

  const carve = /^@carveout:(.+)$/.exec(value);
  if (carve) {
    const def = registry.patterns[carve[1]];
    if (!def) throw new Error(`@carveout: unbekanntes Pattern "${carve[1]}"`);
    return JSON.stringify({ a11y: { native: def.a11y.native, carveOut: def.a11y.carveOut } }, null, 2);
  }

  if (value === "@count:patterns") return countPatterns();
  if (value === "@count:carveouts") return countCarveOuts();

  /* Inline-Zaehler in Fliesstext: die Kennzahl kommt aus der Registry,
     nicht aus einer gepflegten Zahl im Artikel. */
  if (value.includes("@count:")) {
    return value.replace(/@count:patterns/g, countPatterns()).replace(/@count:carveouts/g, countCarveOuts());
  }

  if (value.startsWith("@")) throw new Error(`Unbekannte Build-Time-Direktive: ${value}`);
  return value;
}

/** Rekursiv ueber die Spec: nur Slot-Texte werden ersetzt, nie Attribute. */
function resolveSpec(node) {
  const out = { ...node };
  if (node.slots) {
    out.slots = Object.fromEntries(
      Object.entries(node.slots).map(([k, v]) => [k, resolveInclude(v)])
    );
  }
  if (Array.isArray(node.children)) out.children = node.children.map(resolveSpec);
  return out;
}

/* ---------- Expansion ---------- */

const source = JSON.parse(readFileSync("specs/landing.json", "utf8"));
const spec = resolveSpec(source);

const errors = validate(spec, registry);
if (errors.length) {
  console.error("Landing-Spec ungueltig – kein Rendering:");
  for (const e of errors) console.error(`  - [${e.code}] ${e.path}: ${e.message}`);
  process.exit(1);
}

const markup = expand(spec, registry);

/* ---------- Dokument-Shell ---------- */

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
/* Masthead: die Wortmarke gross, in der Inhaltsspur der Sektionen */
.masthead {
  display: grid;
  grid-template-columns: 1fr min(var(--ax-font-measure-page), calc(100% - 2 * var(--ax-space-inset-region))) 1fr;
  padding-block: var(--ax-space-stack-section) 0;
}
.masthead svg { grid-column: 2; display: block; }
:focus-visible { outline-color: var(--ax-color-focus-ring); }
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
}

/* Scroll-Reveal: CSS-only (animation-timeline), 0 Byte JS. Doppelt bewacht:
   prefers-reduced-motion respektiert Vestibular-Beduerfnisse, @supports laesst
   Browser ohne Scroll-Timelines die Seite einfach ruhig stehen. Landing-only -
   Studio, Pen und SSR bleiben unanimiert. */
@media (prefers-reduced-motion: no-preference) {
  @supports (animation-timeline: view()) {
    @keyframes ax-reveal {
      from { opacity: 0; transform: translateY(1.25rem); }
      to   { opacity: 1; transform: none; }
    }
    [ds-section] > * {
      animation: ax-reveal linear both;
      animation-timeline: view();
      animation-range: entry 0% entry 35%;
    }
  }
}
/* Druck und andere nicht-scrollende Kontexte: Timelines stehen dort auf 0 % -
   ohne diesen Reset waere die gedruckte Seite leer. */
@media print {
  [ds-section] > * { animation: none !important; opacity: 1 !important; transform: none !important; }
}
`.trim();

const html = `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(TITLE)}</title>
<meta name="description" content="${escapeHtml(DESCRIPTION)}">
<meta name="color-scheme" content="light">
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
<header class="masthead">${wordmarkSvg({ height: 64 })}</header>
<main>
${markup}
</main>
<!-- Kein Skript: die Landingpage benutzt kein interaktives Pattern. Das kanonische Markup traegt allein. -->
</body>
</html>
`;

mkdirSync("dist", { recursive: true });
writeFileSync("dist/index.html", html);

const kb = Math.round(Buffer.byteLength(html) / 1024);
console.log(
  `index.html geschrieben (${kb} KB, ${countPatterns()} Patterns in der Registry, ` +
  `${countCarveOuts()} Carve-out, 0 Byte Runtime-JS)`
);
