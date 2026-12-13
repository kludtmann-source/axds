/**
 * Landing page = expander output.
 *
 * The page is not a description of the design system, but a product
 * of it: specs/landing.json runs through the same validate()/expand() path as
 * any form, is styled by the same semantic tokens and checked by the same
 * a11y gate. This script provides only the document shell
 * (doctype, head, <main>) – exactly like build-ssr.mjs and build-pen.mjs.
 *
 * Build-time includes: so that the shown examples are not typed out and
 * therefore cannot drift, this script replaces four directives in slot texts
 * before expansion – all four read from the repository or the
 * registry, none of them produces markup:
 *
 *   @spec:<file>         the spec file as formatted JSON
 *   @markup:<file>       the markup the expander produces for this file
 *   @carveout:<pattern>  the a11y block of the pattern from the registry
 *   @count:patterns      number of patterns   |   @count:carveouts  number of carve-outs
 *
 * Deliberately WITHOUT runtime JS: the landing page uses no interactive pattern,
 * so no script is shipped either. The page is the simplest proof
 * of the claim that the canonical markup carries without JavaScript.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { expand, validate, escapeHtml } from "../src/expander/expand.mjs";
import { BRAND, faviconDataUri, wordmarkSvg } from "../src/brand/mark.mjs";

const registry = JSON.parse(readFileSync("dist/registry.json", "utf8"));
const tokensCss = readFileSync("dist/tokens.css", "utf8");
const componentsCss = readFileSync("src/styles/components.css", "utf8");
const geistSans = readFileSync("assets/fonts/Geist-Variable.woff2").toString("base64");
const geistMono600 = readFileSync("assets/fonts/GeistMono-SemiBold.woff2").toString("base64");

const TITLE = "axds — Gesagt. Geprüft. Gebaut.";
const DESCRIPTION =
  "A11y-first, AI-ready: Aus einem Satz wird eine geprüfte Spezifikation, daraus " +
  "deterministisch barrierefreies HTML. Registry + Expander, fünf Gates, null Runtime-JS.";

/* ---------- Build-time includes ---------- */

const countPatterns = () => String(Object.keys(registry.patterns).length);
const countCarveOuts = () =>
  String(Object.values(registry.patterns).filter(d => d.a11y?.native === null).length);
const countTokens = () => {
  let n = 0;
  (function walk(node) {
    for (const [k, v] of Object.entries(node)) {
      if (k.startsWith("$")) continue;
      if (v && typeof v === "object" && "$value" in v) n++;
      else if (v && typeof v === "object") walk(v);
    }
  })(registry.tokens);
  return String(n);
};

function resolveInclude(value) {
  if (typeof value !== "string") return value;

  const spec = /^@spec:(.+)$/.exec(value);
  if (spec) return JSON.stringify(JSON.parse(readFileSync(spec[1], "utf8")), null, 2);

  const markup = /^@markup:(.+)$/.exec(value);
  if (markup) return expand(JSON.parse(readFileSync(markup[1], "utf8")), registry);

  /* Invariants panel: the REAL error list of this build for a deliberately
     invalid spec. No image claims anything the build does not prove -
     and if the spec accidentally becomes valid, the build fails. */
  const errs = /^@errors:(.+)$/.exec(value);
  if (errs) {
    const errors = validate(JSON.parse(readFileSync(errs[1], "utf8")), registry);
    if (errors.length === 0) {
      throw new Error(`@errors: ${errs[1]} ist valide - das Invarianten-Panel braucht eine invalide Spec.`);
    }
    return [
      "ExpansionError — es entsteht kein Markup.",
      ...errors.map(e => `- [${e.code}] ${e.path}: ${e.message}`),
    ].join("\n");
  }

  const carve = /^@carveout:(.+)$/.exec(value);
  if (carve) {
    const def = registry.patterns[carve[1]];
    if (!def) throw new Error(`@carveout: unbekanntes Pattern "${carve[1]}"`);
    return JSON.stringify({ a11y: { native: def.a11y.native, carveOut: def.a11y.carveOut } }, null, 2);
  }

  if (value === "@count:patterns") return countPatterns();
  if (value === "@count:carveouts") return countCarveOuts();
  if (value === "@count:tokens") return countTokens();

  /* Inline counter in running text: the figure comes from the registry,
     not from a hand-maintained number in the article. */
  if (value.includes("@count:")) {
    return value.replace(/@count:patterns/g, countPatterns())
      .replace(/@count:carveouts/g, countCarveOuts())
      .replace(/@count:tokens/g, countTokens());
  }

  if (value.startsWith("@")) throw new Error(`Unbekannte Build-Time-Direktive: ${value}`);
  return value;
}

/** Recursive over the spec: only slot texts are replaced, never attributes. */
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

/* ---------- Document shell ---------- */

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
/* Masthead: sticky Nav auf der Dark-Page - Wortmarke plus drei ruhige Wege */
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
.masthead nav a:hover, .masthead nav a:focus-visible { color: var(--ax-color-focus-ring); }

/* Neon fuer das Hero-x: die eine Aktion, der eine warme Akzent - die Marke
   darf beides tragen. Overrides nur hier in der Shell, Semantics bleiben rein. */
[ds-hero="plakat"] > [ds-illustration-mark] [ds-stroke="accent"] { stroke: var(--ax-color-action-primary-bg-idle); }
[ds-hero="plakat"] > [ds-illustration-mark] [ds-stroke="coral"]  { stroke: var(--ax-color-text-warm); }
[ds-hero="plakat"] > [ds-illustration-mark] [ds-stroke="ink"]    { stroke: var(--ax-color-text-default); }
[ds-hero="plakat"] > [ds-illustration-mark] {
  filter: drop-shadow(0 0 22px rgba(53, 241, 195, 0.3)) drop-shadow(0 0 30px rgba(255, 122, 92, 0.18));
}

/* Hero-Choreografie (einmal beim Laden, 0 Byte JS): vier Punktsegmente
   erscheinen einzeln, die Coral-Linie zeichnet sich, die Achse folgt. */
@media (prefers-reduced-motion: no-preference) {
  [ds-hero="plakat"] > [ds-illustration-mark] [ds-stroke="accent"] {
    opacity: 0;
    animation: ax-mark-dot 0.01s linear forwards;
  }
  [ds-hero="plakat"] > [ds-illustration-mark] [ds-stroke="accent"]:nth-of-type(1) { animation-delay: 0.15s; }
  [ds-hero="plakat"] > [ds-illustration-mark] [ds-stroke="accent"]:nth-of-type(2) { animation-delay: 0.45s; }
  [ds-hero="plakat"] > [ds-illustration-mark] [ds-stroke="accent"]:nth-of-type(3) { animation-delay: 0.75s; }
  [ds-hero="plakat"] > [ds-illustration-mark] [ds-stroke="accent"]:nth-of-type(4) { animation-delay: 1.05s; }
  [ds-hero="plakat"] > [ds-illustration-mark] [ds-stroke="coral"] {
    stroke-dasharray: 62.3; stroke-dashoffset: 62.3;
    animation: ax-mark-draw 1.1s cubic-bezier(0.6, 0, 0.2, 1) 1.35s forwards;
  }
  [ds-hero="plakat"] > [ds-illustration-mark] [ds-stroke="ink"] {
    stroke-dasharray: 44; stroke-dashoffset: 44;
    animation: ax-mark-draw 0.5s ease-out 2.5s forwards;
  }
}
@keyframes ax-mark-dot { to { opacity: 1; } }
@keyframes ax-mark-draw { to { stroke-dashoffset: 0; } }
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
<html lang="de" data-theme="dark">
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
<header class="masthead">
  ${wordmarkSvg({ height: 42, coral: BRAND.coralNeon, teal: BRAND.tealNeon, ink: BRAND.inkOnDark })}
  <nav aria-label="Bereiche">
    <a href="./components.html">komponenten</a>
    <a href="./tokens.html">tokens · dtcg</a>
    <a href="./cx-labs.html">cx labs</a>
    <a href="./studio.html">studio</a>
  </nav>
</header>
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
